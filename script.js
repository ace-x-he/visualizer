const COLS = 129, ROWS = 90, HEIGHT = 5.5, SPIKE = 3

const renderer = new THREE.WebGLRenderer({antialias:true});
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(0x000000, 30, 100);
const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 300);

const pos = new Float32Array(COLS*ROWS*3);
const col = new Float32Array(COLS*ROWS*3);
const links = [];
for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
        const i = (r*COLS+c);
        pos.set([(c-64) * 0.5, 0, 20 - r], i*3)
        if (c < COLS - 1) links.push(i, i+1);
        if (r < ROWS - 1) links.push(i, i+COLS);
    }

const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
const lineGeo = geo.clone().setIndex(links);
lineGeo.setAttribute('position', geo.attributes.position);
lineGeo.setAttribute('color', geo.attributes.color);

const style = {vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false};

for (const side of [1, -1]) {
    const plane = new THREE.Group();
    plane.add(new THREE.Points(geo, new THREE.PointsMaterial({...style, size: .18})),
              new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({...style, opacity: 0.25})));
    plane.children.forEach(o => o.frustumCulled = false);
    plane.scale.y = side;
    plane.position.y = -6*side;
    scene.add(plane);
}

let ctx, analyser, data, src;
file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    if (!ctx) {
        ctx = new AudioContext();
        analyser = ctx.createAnalyser();
        analyser.fftSize = 4096;
        analyser.smoothingTimeConstant = 0.6;
        analyser.maxDecibels = -15;
        analyser.connect(ctx.destination);
        data = new Uint8Array(analyser.frequencyBinCount);
    }
    ctx.resume();
    msg.textContent = 'Loading...'
    try {
        const buffer = await ctx.decodeAudioData(await f.arrayBuffer());
        if (src) src.stop();
        src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(analyser);
        src.start();
        msg.textContent = 'Playing ' + f.name;
    } catch (e) {
        msg.textContent = 'Error loading audioBuffer';
    }
};

pause.onclick = () => ctx && (ctx.state === 'running' ? ctx.suspend() : ctx.resume());

let yaw = 0, pitch = 0, dist = 42;
const el = renderer.domElement;
el.style.touchAction = 'none';
el.onpointermove = e => {
    if (e.buttons) {
        yaw -= e.movementX * 0.005;
        pitch = Math.max(-1.2, Math.min(1.2, pitch + e.movementY * 0.005));
    }
};
el.onwheel = e => dist = Math.max(10, Math.min(90, dist + e.deltaY * 0.03));

function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
}
onresize = resize;
resize();

function level(band) {
    const bin = i => 40 * 400 ** (i/65) * analyser.fftSize / ctx.sampleRate;
    const lo = bin(band), hi = bin(band + 1), n = Math.floor(lo);
    let v = data[n] + (data[n + 1] - data[n]) * (lo - n);
    for (let k = n + 1; k <= hi; k++) v = Math.max(v, data[k]);
    return v;
}

function draw() {
    requestAnimationFrame(draw);
    if (ctx && ctx.state === 'running') {
        analyser.getByteFrequencyData(data);
        for (let i = COLS * ROWS - 1; i >= COLS; i--) pos[i * 3 + 1] = pos [(i - COLS) * 3 + 1];
        for (let c = 0; c < COLS; c++) {
            const band = Math.abs( c - 64 );
            pos[c * 3 + 1] = (level(band) / 255) ** SPIKE * HEIGHT;
            }
        }
    const color = new THREE.Color();
    const blue = new THREE.Color(0x0055ff), pink = new THREE.Color(0xff1493);
    for ( let i = 0; i < COLS * ROWS; i++ ) {
        const h = pos[i * 3 + 1] / HEIGHT;
        color.copy(blue).lerp(pink, Math.min(1, h * 1.5)).toArray(col, i * 3);
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;

    camera.position.set(dist * Math.sin(yaw) * Math.cos(pitch), dist * Math.sin(pitch), -10 + dist * Math.cos(yaw) * Math.cos(pitch));
    camera.lookAt(0, 0, -10);
    renderer.render(scene, camera);
}
draw();