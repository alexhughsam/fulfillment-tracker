import { chromium, devices } from '@playwright/test';
const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium',
  args: ['--use-fake-device-for-media-capture', '--use-fake-ui-for-media-capture']
});
const ctx = await browser.newContext({ ...devices['iPhone 14'], isMobile: false, permissions: ['microphone'] });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:3199/login').catch(()=>{});
const r = await page.evaluate(async () => {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = ['audio/mp4','audio/webm;codecs=opus','audio/webm'].filter(m => MediaRecorder.isTypeSupported(m));
    s.getTracks().forEach(t=>t.stop());
    return { ok: true, mime };
  } catch (e) { return { ok: false, name: e?.name, msg: String(e) }; }
});
console.log(JSON.stringify(r));
await browser.close();
