export const css = /* css */ `
:host { all: initial; }
* { box-sizing: border-box; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }
.wrap { --brand: #0F766E; --size: 60px; --offx: 20px; --offy: 20px; pointer-events: none; position: fixed; right: var(--offx); bottom: var(--offy); display: flex; flex-direction: column; align-items: flex-end; gap: 12px; opacity: 0; transition: opacity .3s; }
.wrap.ready { opacity: 1; }
.wrap.left { right: auto; left: var(--offx); align-items: flex-start; }
button { cursor: pointer; font: inherit; }
.launcher, .pill, .preview, .open .panel, .tab { pointer-events: auto; }
.sidebar .launcher, .sidebar .pill { display: none !important; }
.tab { --brand: #0F766E; position: fixed; top: 50%; right: 0; transform: translateY(-50%); display: none; align-items: center; gap: 8px; border: 0; background: var(--brand); color: #fff; font-size: 14px; font-weight: 600; letter-spacing: .01em; writing-mode: vertical-rl; padding: 16px 10px; border-radius: 12px 0 0 12px; box-shadow: 0 6px 24px rgba(15, 23, 42, .2); cursor: pointer; }
.tab.left { right: auto; left: 0; border-radius: 0 12px 12px 0; transform: translateY(-50%) rotate(180deg); }
.tab.show { display: inline-flex; }
.tab .badge { position: static; border-color: var(--brand); writing-mode: horizontal-tb; }
button:focus-visible, textarea:focus-visible, input:focus-visible, a:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }

.launcher { position: relative; width: var(--size); height: var(--size); border-radius: 50%; border: 0; background: var(--brand); color: #fff; display: grid; place-items: center; box-shadow: 0 6px 24px rgba(15, 23, 42, .22); transition: transform .2s ease; }
.launcher:hover { transform: scale(1.05); }
.launcher svg { width: calc(var(--size) * 0.43); height: calc(var(--size) * 0.43); position: absolute; transition: transform .25s ease, opacity .2s; }
.launcher .ic-close { opacity: 0; transform: rotate(-90deg); }
.open .launcher .ic-chat { opacity: 0; transform: rotate(90deg) scale(.6); }
.open .launcher .ic-close { opacity: 1; transform: none; }
.badge { position: absolute; top: -2px; right: -2px; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: #E11D48; color: #fff; font-size: 11px; font-weight: 700; display: none; align-items: center; justify-content: center; border: 2px solid #fff; }
.badge.show { display: inline-flex; }

.pill, .preview { border: 0; background: #fff; color: #0F172A; box-shadow: 0 6px 24px rgba(15, 23, 42, .14); display: none; }
.pill { padding: 10px 14px; border-radius: 999px; font-size: 14px; font-weight: 600; }
.pill.show { display: block; animation: pop .35s ease; }
.preview { max-width: 300px; text-align: left; padding: 12px 14px; border-radius: 14px; font-size: 14px; line-height: 1.4; flex-direction: column; gap: 4px; }
.preview strong { font-size: 12px; color: #64748B; font-weight: 600; }
.preview.show { display: flex; animation: pop .35s ease; }

.panel { width: 370px; height: min(600px, calc(100vh - 110px)); background: #fff; border-radius: 18px; box-shadow: 0 12px 48px rgba(15, 23, 42, .22); display: flex; flex-direction: column; overflow: hidden; transform-origin: bottom right; transform: translateY(12px) scale(.96); opacity: 0; pointer-events: none; transition: transform .22s ease, opacity .18s ease; }
.left .panel { transform-origin: bottom left; }
.open .panel { transform: none; opacity: 1; pointer-events: auto; }

.head { background: var(--brand); color: #fff; padding: 20px 18px 18px; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.title { font-size: 19px; font-weight: 700; letter-spacing: -.01em; }
.sub { font-size: 13.5px; opacity: .9; margin-top: 4px; line-height: 1.4; }
.status { font-size: 12px; margin-top: 10px; display: inline-flex; align-items: center; gap: 6px; opacity: .95; }
.status::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: rgba(255,255,255,.55); }
.status.on::before { background: #4ADE80; box-shadow: 0 0 0 3px rgba(74, 222, 128, .25); }
.close { border: 0; background: rgba(255,255,255,.14); color: #fff; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; flex: none; }
.close:hover { background: rgba(255,255,255,.24); }
.head-actions { display: flex; gap: 8px; flex: none; }
.wa-head { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: #fff; background: rgba(255,255,255,.14); text-decoration: none; }
.wa-head:hover { background: #25D366; }
.wa-card { display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin: 2px 0; background: #fff; border: 1px solid #E2E8F0; border-radius: 14px; color: #0F172A; text-decoration: none; box-shadow: 0 1px 2px rgba(15,23,42,.04); transition: border-color .15s, box-shadow .15s, transform .15s; }
.wa-card:hover { border-color: #25D366; box-shadow: 0 4px 14px rgba(37,211,102,.18); transform: translateY(-1px); }
.wa-card:focus-visible, .wa-head:focus-visible { outline: 2px solid #25D366; outline-offset: 2px; }
.wa-ico { width: 40px; height: 40px; border-radius: 12px; background: #25D366; color: #fff; display: grid; place-items: center; flex: none; }
.wa-txt { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.wa-txt b { font-size: 14.5px; font-weight: 650; }
.wa-txt span { font-size: 12.5px; color: #64748B; margin-top: 1px; }
.wa-go { color: #94A3B8; flex: none; }
.wa-card:hover .wa-go { color: #25D366; }
.call-head:hover { background: rgba(255,255,255,.3); }
.call-teaser { width: 100%; font: inherit; text-align: left; cursor: pointer; }
.call-teaser:hover { border-color: #7C3AED; box-shadow: 0 4px 14px rgba(124,58,237,.16); }
.call-teaser:hover .wa-go { color: #7C3AED; }
.call-ico { background: #7C3AED; }
.card { width: 100%; max-width: 290px; background: #fff; border: 1px solid #E2E8F0; border-radius: 16px; border-top-left-radius: 6px; padding: 14px; color: #0F172A; box-shadow: 0 2px 10px rgba(15,23,42,.06); animation: card-in .3s ease-out; }
@keyframes card-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.card-head b { font-size: 15px; font-weight: 650; line-height: 1.3; }
.card-badge { flex: none; font-size: 11.5px; font-weight: 700; color: #047857; background: #ECFDF5; border-radius: 999px; padding: 2px 8px; }
.card-sub { font-size: 12.5px; color: #64748B; margin-top: 2px; }
.card-lines { list-style: none; margin: 10px 0 0; padding: 0; font-size: 13.5px; }
.card-lines li { display: flex; justify-content: space-between; gap: 10px; padding: 5px 0; border-top: 1px solid #F1F5F9; }
.card-lines li span:last-child { font-variant-numeric: tabular-nums; white-space: nowrap; }
.card-price { display: flex; justify-content: space-between; align-items: baseline; margin-top: 10px; padding-top: 10px; border-top: 1px solid #E2E8F0; font-size: 13px; color: #64748B; }
.card-price b { font-size: 19px; color: #0F172A; font-variant-numeric: tabular-nums; }
.card-btn { display: flex; align-items: center; justify-content: center; height: 42px; margin-top: 12px; border-radius: 12px; background: var(--brand); color: #fff; font-weight: 650; font-size: 14.5px; text-decoration: none; }
.card-payment .card-btn { background: #FFC439; color: #111; }
.card-btn:hover { filter: brightness(.96); }
.card-btn:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
.card-paid { border-color: #A7F3D0; }
.call-dial { font-size: 12.5px; color: #64748B; margin-top: 6px; text-decoration: underline; }
button.call-dial { background: none; border: 0; padding: 0; cursor: pointer; font: inherit; font-size: 12.5px; text-align: left; align-self: flex-start; }
button.call-dial:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; border-radius: 4px; }
.call-card { display: flex; flex-direction: column; gap: 4px; padding: 14px; background: #fff; border: 1px solid #E2E8F0; border-radius: 14px; color: #0F172A; }
.call-card b { font-size: 14.5px; font-weight: 650; }
.call-card > span { font-size: 12.5px; color: #64748B; }
.call-row { display: flex; gap: 8px; margin-top: 8px; }
.call-row input { flex: 1; min-width: 0; height: 38px; border: 1px solid #CBD5E1; border-radius: 10px; padding: 0 10px; font: inherit; font-size: 14px; color: #0F172A; background: #fff; }
.call-row input:focus { outline: 2px solid var(--brand); outline-offset: 1px; border-color: transparent; }
.call-row button { height: 38px; border: 0; border-radius: 10px; padding: 0 14px; background: var(--brand); color: #fff; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.call-row button:disabled { opacity: .6; cursor: default; }
.call-err { color: #B91C1C; font-size: 12.5px; margin-top: 4px; }
.call-ok { display: flex; gap: 10px; align-items: center; color: var(--brand); }
.call-ok div { display: flex; flex-direction: column; color: #0F172A; }
.call-ok span { font-size: 12.5px; color: #64748B; }

.list { flex: 1; overflow-y: auto; padding: 16px 14px; display: flex; flex-direction: column; gap: 10px; background: #F8FAFC; overscroll-behavior: contain; }
.row { display: flex; flex-direction: column; max-width: 82%; animation: rise .2s ease; }
.row.me { align-self: flex-end; align-items: flex-end; }
.row.them { align-self: flex-start; }
.meta { font-size: 11.5px; color: #64748B; margin: 0 4px 4px; display: flex; align-items: center; gap: 6px; }
.ai-tag { font-size: 10px; font-weight: 700; color: var(--brand); background: color-mix(in srgb, var(--brand) 12%, white); padding: 1px 5px; border-radius: 4px; }
.bubble { padding: 10px 13px; border-radius: 16px; font-size: 14.5px; line-height: 1.45; white-space: pre-wrap; word-wrap: break-word; }
.them .bubble { background: #fff; color: #0F172A; border: 1px solid #E2E8F0; border-top-left-radius: 6px; }
.me .bubble { background: var(--brand); color: #fff; border-top-right-radius: 6px; }
.bubble a { color: inherit; text-decoration: underline; }
.row > * + * { margin-top: 4px; }
.media { display: block; border-radius: 14px; overflow: hidden; background: #E2E8F0; border: 1px solid #E2E8F0; max-width: 240px; }
.media img { display: block; width: 100%; max-height: 300px; object-fit: cover; }
.media.video { width: 240px; max-width: 100%; max-height: 300px; background: #0F172A; }
.audio { width: 240px; max-width: 100%; }
.file { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 14px; background: #fff; border: 1px solid #E2E8F0; color: #0F172A; text-decoration: none; max-width: 240px; }
.file svg { color: var(--brand); flex: none; }
.file:hover { border-color: color-mix(in srgb, var(--brand) 40%, #E2E8F0); }
.file-text { display: flex; flex-direction: column; min-width: 0; }
.file-text b { font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.file-text small { font-size: 12px; color: #64748B; }
.uploading { position: relative; overflow: hidden; padding: 10px 13px; border-radius: 16px; border-top-right-radius: 6px; background: color-mix(in srgb, var(--brand) 14%, white); color: #0F172A; font-size: 13.5px; }
.uploading i { position: absolute; left: 0; bottom: 0; height: 3px; width: 0; background: var(--brand); transition: width .2s; }

.email-card { background: #fff; border: 1px solid #E2E8F0; border-radius: 14px; padding: 12px; font-size: 13px; color: #334155; display: flex; flex-direction: column; gap: 8px; }
.email-row { display: flex; gap: 6px; }
.email-row input { flex: 1; min-width: 0; border: 1px solid #CBD5E1; border-radius: 10px; padding: 8px 10px; font-size: 14px; outline: none; }
.email-row button { border: 0; border-radius: 10px; background: var(--brand); color: #fff; padding: 0 14px; font-weight: 600; }
.email-done { font-size: 13px; color: #0F766E; text-align: center; }
.error { font-size: 12.5px; color: #B91C1C; text-align: center; }

.typing { display: none; align-items: center; gap: 4px; padding: 0 18px 8px; background: #F8FAFC; }
.typing.show { display: flex; }
.typing span { width: 6px; height: 6px; border-radius: 50%; background: #94A3B8; animation: blink 1.2s infinite; }
.typing span:nth-child(2) { animation-delay: .2s; }
.typing span:nth-child(3) { animation-delay: .4s; }
.typing-label { font-size: 12px; color: #64748B; margin-left: 6px; font-style: normal; }

.composer { display: flex; align-items: flex-end; gap: 8px; padding: 10px 10px 10px 14px; border-top: 1px solid #E2E8F0; background: #fff; }
.input:focus-visible { outline: none; }
.composer:focus-within { box-shadow: inset 0 2px 0 -1px color-mix(in srgb, var(--brand) 40%, transparent); }
.input { flex: 1; resize: none; border: 0; outline: none; font-size: 14.5px; line-height: 1.45; max-height: 120px; padding: 8px 0; color: #0F172A; background: transparent; }
.send { width: 38px; height: 38px; border: 0; border-radius: 12px; background: var(--brand); color: #fff; display: grid; place-items: center; flex: none; transition: opacity .15s; }
.send:disabled { opacity: .5; }
.attach { width: 34px; height: 38px; margin-left: -6px; border: 0; border-radius: 10px; background: transparent; color: #64748B; display: grid; place-items: center; flex: none; cursor: pointer; transition: color .15s, background .15s; }
.attach:hover { color: var(--brand); background: #F1F5F9; }
.attach:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
.attach:disabled { opacity: .45; cursor: default; }
.file-input { display: none; }
.panel.dropping { outline: 3px dashed var(--brand); outline-offset: -6px; }
.brand { display: flex; align-items: center; justify-content: flex-end; gap: 5px; padding: 0 14px 10px; background: #fff; color: #64748B; text-decoration: none; font-size: 10.5px; line-height: 1; }
.brand .by { letter-spacing: .06em; font-weight: 500; }
.brand .name { font-weight: 700; color: #334155; font-size: 11.5px; letter-spacing: -.01em; }
.brand svg { flex: none; }
.brand:hover .name { color: #0F172A; }

@keyframes blink { 0%, 80%, 100% { opacity: .3; } 40% { opacity: 1; } }
@keyframes rise { from { opacity: 0; transform: translateY(4px); } }
@keyframes pop { from { opacity: 0; transform: translateY(6px) scale(.97); } }

@media (max-width: 480px) {
  .open .panel { position: fixed; inset: 0; width: 100vw; height: 100dvh; border-radius: 0; }
  .open .launcher, .open .pill, .open .preview { display: none; }
}
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
`;
