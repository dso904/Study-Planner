// Optional asset regeneration with Playwright Chromium. The website bundles
// the finished texture so no drawing work runs during the opening sequence.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

function paintCorona() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    const half = canvas.width / 2;
    const radius = half * 3 / 8;
    ctx.setTransform(1, 0, 0, 1, half, half);
    ctx.fillStyle = '#010102';
    ctx.fillRect(-half, -half, canvas.width, canvas.height);

    // A fixed seed keeps the same pattern of streamers on every opening.
    let seed = 615;
    const random = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    };
    const glow = ctx.createRadialGradient(0, 0, radius, 0, 0, half);
    glow.addColorStop(0, '#fff8dc');
    glow.addColorStop(.008, '#ffd69f');
    glow.addColorStop(.04, '#efaf6e80');
    glow.addColorStop(.13, '#ddac873b');
    glow.addColorStop(.35, '#a5b9e314');
    glow.addColorStop(1, '#6c89b000');
    ctx.fillStyle = glow;
    ctx.fillRect(-half, -half, canvas.width, canvas.height);

    ctx.globalCompositeOperation = 'lighter';
    const ray = ctx.createLinearGradient(0, 0, 1, 0);
    ray.addColorStop(0, '#ffdfba29');
    ray.addColorStop(.36, '#c8d8f80a');
    ray.addColorStop(1, '#bbcaff00');
    ctx.fillStyle = ray;
    for (let i = 0; i < 3600; i++) {
        const angle = random() * 2 * Math.PI;
        const arc = Math.sin(angle * 6) * .6 + Math.cos(angle * 13) * .3 + Math.sin(angle * 25) * .1;
        const reach = 6 + (1.2 + arc) * 130 * random() ** 2;
        const bend = reach * (.26 * Math.cos(angle * 6) + .09 * (random() - .5));
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        ctx.setTransform(reach * x, reach * y, -y, x, half + radius * x, half + radius * y);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(.5, 0, 1, bend);
        ctx.quadraticCurveTo(.5, 1, 0, 1 + random() * 5);
        ctx.fill();
    }
    return canvas.toDataURL('image/webp', .92);
}

const browser = await chromium.launch();
try {
    const page = await browser.newPage();
    const url = await page.evaluate(paintCorona);
    await writeFile(new URL('../src/app/(public)/corona.webp', import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
} finally {
    await browser.close();
}
