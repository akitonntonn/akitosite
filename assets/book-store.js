// Serialize the quota check and record update in IndexedDB. localStorage is
// retained for older tabs and readers, but its cross-tab snapshots may lag.
(() => {
  const key="meicho_v2";
  let database;
  function open(){
    if(database)return database;
    database=new Promise((resolve,reject)=>{
      const req=indexedDB.open("akt-books",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("records");
      req.onblocked=req.onerror=()=>reject(Error("Book storage unavailable"));
      req.onsuccess=()=>{
        const db=req.result;
        db.onversionchange=()=>{db.close();database=null;};
        resolve(db);
      };
    }).catch(e=>{database=null;throw e;});
    return database;
  }
  function newer(record){
    let legacy;
    try{legacy=JSON.parse(localStorage.getItem(key));}catch{}
    return legacy?.cards && (!record || legacy.total>record.total) ? legacy : record;
  }
  async function transact(change){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("records",change?"readwrite":"readonly");
      const store=tx.objectStore("records"),req=store.get(key);
      let record,saved=false,failure;
      req.onsuccess=()=>{
        try{
          record=newer(req.result);
          if(!change)return;
          const next=change(record);
          if(!next)return;
          record=next;
          store.put(record,key);
          saved=true;
        }catch(error){failure=error;tx.abort();}
      };
      tx.onabort=()=>reject(failure||tx.error||Error("Book write aborted"));
      tx.oncomplete=()=>{
        if(change&&record){
          try{localStorage.setItem(key,JSON.stringify(record));}catch{/* IndexedDB committed. */}
        }
        resolve({record,saved});
      };
    });
  }
  window.AKTBooks={
    read:async()=>(await transact()).record,
    update:change=>navigator.locks?navigator.locks.request(key,()=>transact(change)):transact(change)
  };
})();
