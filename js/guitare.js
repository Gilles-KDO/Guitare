/* Guitare : dessin original, affiché tant qu'aucune photo n'est fournie. */
const body='M158 0C110 0 60 30 54 88C52 130 80 170 72 215C60 270 0 320 0 405C0 540 110 620 226 620C345 620 450 540 450 410C450 330 395 280 368 225C352 190 374 130 384 88C387 68 370 58 354 68C330 92 300 122 268 112C240 104 232 80 232 50L232 0Z';
const R=(x,y,w,h,f,r=4)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`;
const frets=[...Array(17)].map((_,i)=>640*(1-Math.pow(2,-(i+1)/12))/ (1-Math.pow(2,-22/12))-640);
export const GUITARE = `<svg viewBox="-20 -660 490 1300" aria-hidden="true"><defs><radialGradient id="r" cx=".42" cy=".55" r=".68"><stop offset="0" stop-color="#b81526"/><stop offset=".6" stop-color="#8a0e1b"/><stop offset="1" stop-color="#3d050b"/></radialGradient><linearGradient id="c" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#aeb2b8"/><stop offset="1" stop-color="#e6e8ea"/></linearGradient><clipPath id="k"><path d="${body}"/></clipPath></defs>
<path d="${body}" fill="url(#r)" stroke="#2b0307" stroke-width="5"/>
<g clip-path="url(#k)"><path d="M70 30C20 90 100 160 84 230C70 300 22 330 26 420C40 330 120 300 128 220C132 140 60 110 110 20Z" fill="#fff" opacity=".16"/><path d="M450 400C440 520 340 600 226 604C340 640 480 580 470 400Z" fill="#000" opacity=".3"/></g>
<path d="M240 100C262 122 290 118 306 130L352 250C362 280 318 330 314 390L268 398L264 130Z" fill="#ecdcb8" stroke="#b7a57c" stroke-width="2"/>
${R(156,-645,78,757,'#ecdcb8',2)}${R(160,-645,70,755,'#2c1712',1)}
${frets.map(y=>R(160,y,70,3,'#c4c1ba',0)).join('')}
${[2,4,6,8,11,14,16].map(i=>{const a=(frets[i-1]+frets[i])/2,h=Math.min(20,(frets[i]-frets[i-1])*.3);return `<path d="M170 ${a-h/2}L220 ${a-h/2}L212 ${a+h/2}L178 ${a+h/2}Z" fill="#efe7d6"/>`}).join('')}
${[122,272].map(y=>R(136,y,130,64,'#ecdcb8',5)+R(142,y+6,118,52,'url(#c)',5)+[0,1,2,3,4,5].map(i=>`<circle cx="${166+i*14}" cy="${y+20}" r="3" fill="#70747a"/>`).join('')).join('')}
${R(136,352,132,20,'url(#c)',10)}${R(132,404,140,22,'url(#c)',11)}
${[0,1,2,3,4,5].map(i=>`<path d="M${168+i*11} -645L${165+i*14} 410" stroke="#e8e6e2" stroke-width="${2.4-i*.3}"/>`).join('')}
${[[380,392],[314,426],[376,474],[314,510]].map(([x,y])=>`<circle cx="${x+3}" cy="${y+5}" r="20" fill="#000" opacity=".35"/><circle cx="${x}" cy="${y}" r="19" fill="#c98a2b"/><circle cx="${x}" cy="${y}" r="11" fill="#f0c56a"/>`).join('')}
<circle cx="104" cy="90" r="12" fill="url(#c)"/><circle cx="104" cy="90" r="6" fill="#ecdcb8"/></svg>`;
