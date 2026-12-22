// The admin's own small stylesheet, in the site's colours.
export const STYLE = `
:root{color-scheme:light dark;--bg:light-dark(#fff,#0b1426);--ink:light-dark(#1f2d44,#e6edf8);--mute:light-dark(#46556b,#93a3bb);--blue:light-dark(#2b62ab,#8dbaf0);--line:light-dark(#dde5ef,#1c2a44);--sky:light-dark(#b9d8f7,#0f2142)}
*{box-sizing:border-box;min-width:0}
body{margin:0 auto;padding:0 22px 60px;max-width:720px;color:var(--ink);background:linear-gradient(var(--sky),var(--bg) 260px) no-repeat,var(--bg);font:17px/1.6 system-ui,sans-serif;overflow-wrap:break-word}
nav{display:flex;flex-wrap:wrap;gap:4px 24px;padding:22px 0}
nav a,footer a{color:inherit;text-decoration:none;min-height:44px;display:inline-flex;align-items:center}
nav [aria-current]{box-shadow:inset 0 -1px currentColor}
h1,h2,h3{font-family:Georgia,serif;font-weight:400;line-height:1.2;margin:0}
h1{font-size:36px;margin:28px 0 24px}h2{font-size:24px;margin:48px 0 8px}h3{font-size:20px}
p{margin:6px 0}.mute,.small{color:var(--mute)}.small{font-size:14px}
a{color:var(--blue)}
.list{list-style:none;padding:0;margin:20px 0}.list>li{padding:22px 0;border-top:1px solid var(--line)}
.fresh{box-shadow:-14px 0 0 -11px var(--blue)}
.line{display:grid;grid-template-columns:1fr auto auto;gap:0 18px;align-items:center;padding:6px 0!important}
.said span{color:var(--mute);margin-right:6px}
.row{display:flex;flex-wrap:wrap;gap:4px 24px;align-items:center;margin-top:8px}.row form{display:flex;gap:24px}
button,.act{font:500 16px system-ui,sans-serif;min-height:44px;padding:0;border:0;background:none;color:var(--blue);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
.main{border:1px solid var(--blue);border-radius:99px;padding:0 22px}
button:disabled{opacity:.5}
.say{font-size:18px;margin:0 0 24px}
summary{cursor:pointer;color:var(--mute);min-height:44px;display:flex;align-items:center}summary::before{content:'+';margin-right:8px}details[open]>summary::before{content:'–'}
label{display:block;margin:18px 0;color:var(--mute);font-size:15px}
input,textarea{display:block;width:100%;font:17px/1.6 system-ui,sans-serif;color:var(--ink);background:transparent;border:0;border-bottom:1px solid var(--mute);border-radius:0;padding:8px 0;min-height:44px}
textarea{resize:vertical}
fieldset{border:0;padding:0;margin:24px 0}legend{font:20px Georgia,serif;padding:0}
.fields{display:grid;grid-template-columns:1fr 1fr;gap:0 24px;margin-bottom:36px}.fields .full{grid-column:1/-1}.fields button{justify-self:start}
:focus-visible{outline:2px solid var(--blue);outline-offset:3px}
footer{margin-top:64px;display:flex;gap:24px;font-size:14px;color:var(--mute)}
@media(max-width:480px){.fields,.line{grid-template-columns:1fr}.line{padding:12px 0!important}}
`;
