# Original travel illustrations, shared between the index and lessons.
ART = {
 "cafe": """
 <g transform="rotate(-10 56 60)"><path fill="white" d="M26 32h57l-7 65H34Z"/>
 <path fill="#65d3b3" d="M28 49h53l-3 33H32Z"/>
 <path fill="#ff825c" d="M32 19h46l4 11H27Z"/><rect fill="#ff936b" x="21" y="28" width="67" height="9" rx="3"/>
 <path fill="white" d="M54 75Q34 60 47 57Q52 56 54 61Q61 52 66 60Q70 65 54 75Z"/></g>
 <g transform="rotate(12 89 82)"><circle fill="#e79b4e" cx="89" cy="82" r="20"/><circle fill="#ffcc75" cx="87" cy="79" r="19"/>
 <path stroke-width="5" d="M84 68h1M96 75h1M82 82h1M92 90h1M74 74h1"/></g>""",
 "train": """
 <path d="M38 78l-20 23m62-23 20 23M27 94h66M34 85h52" stroke-width="4"/>
 <rect x="23" y="15" width="73" height="70" rx="16" fill="#fff"/>
 <path d="M23 59h73v9Q96 85 80 85H39Q23 85 23 68Z" fill="#6285ea"/>
 <rect x="31" y="30" width="57" height="23" rx="4" fill="#b9ebff"/>
 <path d="M60 30v23M49 23h21"/><path stroke="white" d="M38 46l10-10M70 46l10-10"/>
 <g fill="#ffe68d"><circle cx="39" cy="72" r="6"/><circle cx="80" cy="72" r="6"/></g>""",
 "shopping": """
 <path fill="#ed8898" d="M26 37h62l14 58H19Z"/><path fill="#fcafb6" d="M26 37h51l5 58H16Z"/>
 <path d="M36 45C30 5 67 5 65 45M52 37Q58 4 78 37"/>
 <path fill="#fff" d="M46 53l6 10 12 2-9 9 2 11-11-5-10 5 2-12-9-8 12-2Z"/>
 <g transform="rotate(18 86 63)"><path d="M84 35v21"/><path fill="#fff3b3" d="M73 60l11-11 12 11v22H73Z"/><circle cx="84" cy="59" r="2"/></g>""",
 "hotel": """
 <path d="M45 40V14h28v26M45 19h28M36 91v9m45-9v9" stroke-width="5"/>
 <rect x="22" y="34" width="74" height="60" rx="10" fill="#48b99b"/>
 <rect x="19" y="34" width="65" height="60" rx="10" fill="#81dfbd"/>
 <path d="M33 46v36m13-36v36m13-36v36m13-36v36"/>
 <g transform="rotate(-18 62 64)"><rect x="47" y="53" width="34" height="23" rx="4" fill="#fff"/><path fill="#ff9661" d="M52 70l10-13 7 8 4-4 5 9Z"/></g>""",
 "restaurant": """
 <circle cx="53" cy="60" r="40" fill="#fff"/><circle cx="53" cy="60" r="32" fill="#ffdf94"/>
 <path fill="white" d="M32 49Q34 35 52 40Q71 36 69 49C92 61 67 82 56 76Q31 87 33 68Q19 63 32 49Z"/>
 <circle cx="52" cy="58" r="12" fill="#ffae2c"/><path d="M45 56l4-4" stroke="white"/>
 <g transform="rotate(12 95 64)" fill="#f99676"><path d="M88 21v22q0 6 6 8v41q6 9 10 0l-3-41q6-3 6-8V21M97 21v17"/></g>""",
 "photo": """
 <g transform="rotate(9 58 62)"><rect x="26" y="23" width="15" height="12" rx="3" fill="#ff8764"/>
 <path d="M47 36l7-14h23l6 14" fill="#c4aff9"/>
 <rect x="13" y="32" width="92" height="57" rx="9" fill="white"/><path d="M13 47h92v29H13Z" fill="#9e8ae4"/>
 <circle cx="60" cy="61" r="23" fill="#fff"/><circle cx="60" cy="61" r="16" fill="#7dd5cf"/>
 <path d="M52 59q1-5 6-6" stroke="#fff" stroke-width="5"/><circle cx="27" cy="41" r="3" fill="#ff805b"/></g>"""
}

def icon(scene):
    return f"""<svg aria-hidden="true" viewBox="0 0 120 114" class="drawing">
    <ellipse cx="60" cy="100" rx="44" ry="6" fill="#173646" opacity=".11"/>
    <g stroke="#183544" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round">{ART[scene['slug']]}
    <path d="M8 21v13M2 27h12M102 8v13m-6-7h12" stroke-width="2.6"/></g></svg>"""
