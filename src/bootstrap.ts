// Paint the lightweight HTML welcome before parsing the large application.
// A rendering boundary, not a timer, fixed dwell or native overlay.
export {};
const shell = document.getElementById('startup-welcome');
const background = new Image();
background.src = './branding/welcome-background.jpg';
await Promise.all([
  ...Array.from(shell?.querySelectorAll<HTMLImageElement>('img') ?? []).map(image => image.decode().catch(() => undefined)),
  background.decode().catch(() => undefined),
]);
await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
performance.mark('welcome-assets-painted');
(window as Window & {ZhiyuWelcomeFrame?: {painted():void}}).ZhiyuWelcomeFrame?.painted();
void import('./main');
