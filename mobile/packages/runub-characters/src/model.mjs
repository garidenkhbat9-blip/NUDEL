import * as THREE from 'three';
export function buildCharacter(c) {
    const root = new THREE.Group();
    root.name = `RunUB ${c.name}`;
    const actor = new THREE.Group();
    root.add(actor);
    // One cube buffer per runner, with shared palette materials. No textures or external assets.
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const materials = new Map();
    function box(parent, name, size, pos, color, rotation = 0) {
        let material = materials.get(color);
        if (!material) {
            material = new THREE.MeshStandardMaterial({ color, roughness: .72, flatShading: true });
            materials.set(color, material);
        }
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = name;
        mesh.scale.set(...size);
        mesh.position.set(...pos);
        mesh.rotation.z = rotation;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
    }
    const b = c.bodyScale, h = c.headScale, l = c.legScale;
    const hip = .78 * l, shoulder = hip + .77 * b, headY = hip + .91 * b + .50 * h;
    const body = new THREE.Group();
    body.position.y = hip;
    body.scale.setScalar(b);
    actor.add(body);
    const bulky = ['hoodie', 'armor', 'suit'].includes(c.costume);
    box(body, 'neck', [.30, .24, .30], [0, .88, 0], c.skin);
    box(body, 'torso', [bulky ? 1.02 : .88, .80, .54], [0, .43, 0], c.shirt);
    box(body, 'collar', [.46, .10, .58], [0, .81, .01], c.accent);
    box(body, 'hem', [bulky ? 1.04 : .9, .10, .58], [0, .07, 0], c.pants);
    switch (c.costume) {
        case 'runner':
            box(body, 'contrast race panel', [.35, .62, .045], [-.22, .43, .293], c.accent);
            box(body, 'race bib', [.34, .28, .06], [.13, .5, .31], '#fff5e4');
            for (const x of [.07, .19])
                box(body, 'bib number', [.045, .15, .025], [x, .5, .355], c.pants);
            break;
        case 'hoodie':
            box(body, 'oversize hood', [1.05, .36, .7], [0, .84, -.12], c.shirt);
            box(body, 'kangaroo pocket', [.64, .25, .13], [0, .26, .33], c.accent);
            for (const side of [-1, 1])
                box(body, 'hood drawstring', [.045, .29, .05], [side * .17, .65, .31], '#fff5ed');
            box(body, 'pocket seam', [.48, .035, .035], [0, .35, .41], c.shirt);
            break;
        case 'jacket':
            box(body, 'tee insert', [.38, .70, .07], [0, .45, .3], '#fff5e4');
            for (const side of [-1, 1]) {
                box(body, 'jacket lapel', [.16, .52, .09], [side * .23, .54, .35], c.accent, side * -.15);
                box(body, 'cargo pocket', [.25, .24, .14], [side * .32, .22, .35], c.pants);
                box(body, 'pocket flap', [.27, .055, .16], [side * .32, .32, .36], c.accent);
            }
            break;
        case 'armor':
            box(body, 'chest shell', [.87, .56, .2], [0, .48, .32], c.pants);
            box(body, 'power core', [.31, .31, .08], [0, .5, .46], c.accent, Math.PI / 4);
            for (const side of [-1, 1])
                box(body, 'hip armor', [.27, .28, .66], [side * .48, .06, 0], c.shirt);
            break;
        case 'suit':
            box(body, 'life support console', [.62, .43, .18], [0, .48, .36], c.pants);
            box(body, 'console screen', [.35, .19, .04], [-.05, .55, .47], c.accent);
            for (const side of [-1, 1])
                box(body, 'console switch', [.10, .07, .04], [side * .13, .36, .47], c.shoes);
            box(body, 'utility belt', [1.08, .13, .65], [0, .07, 0], c.accent);
            break;
        case 'ninja':
            box(body, 'wrap diagonal', [.16, .84, .06], [0, .44, .31], c.accent, -.52);
            box(body, 'obi belt', [.95, .18, .65], [0, .14, 0], c.accent);
            box(body, 'belt knot', [.23, .22, .15], [.17, .13, .39], c.shoes);
            box(body, 'tunic flap', [.52, .32, .1], [0, -.08, .27], c.shirt);
            break;
        case 'skirt':
            for (const side of [-1, 0, 1])
                box(body, 'pleated skirt', [.40, .36, .63], [side * .35, -.01, side === 0 ? .03 : .055], side === 0 ? c.shirt : c.pants, -side * .12);
            box(body, 'skirt trim', [1.16, .08, .72], [0, -.18, .075], c.accent);
            box(body, 'star badge', [.23, .23, .065], [0, .55, .31], c.accent, Math.PI / 4);
            break;
        case 'captain':
            box(body, 'long coat left', [.38, .44, .6], [-.27, -.07, 0], c.shirt);
            box(body, 'long coat right', [.38, .44, .6], [.27, -.07, 0], c.shirt);
            for (const side of [-1, 1]) {
                box(body, 'captain lapel', [.14, .60, .075], [side * .25, .48, .32], c.accent, -side * .22);
                for (const y of [.3, .5])
                    box(body, 'gold button', [.07, .07, .06], [side * .1, y, .32], c.accent);
            }
            break;
    }
    function arm(side) {
        const group = new THREE.Group();
        group.position.set(side * (bulky ? .65 : .58) * b, shoulder, 0);
        actor.add(group);
        const long = c.costume !== 'runner' && c.costume !== 'skirt';
        box(group, 'forearm', [.25 * b, .35, .29 * b], [0, -.40, 0], c.costume === 'armor' ? c.pants : c.skin);
        box(group, 'sleeve', [(bulky ? .40 : .31) * b, long ? .57 : .28, .40 * b], [0, -.22, 0], c.shirt);
        box(group, 'hand', [.29 * b, .26, .33 * b], [0, -.57, 0], c.costume === 'armor' ? c.pants : c.skin);
        box(group, 'cuff', [.34 * b, .12, .43 * b], [0, long ? -.45 : -.31, 0], c.accent);
        if (c.costume === 'armor' || c.costume === 'captain')
            box(group, 'shoulder pad', [.48 * b, .2, .48 * b], [0, .015, 0], c.accent);
        return group;
    }
    const leftArm = arm(-1), rightArm = arm(1);
    function leg(side) {
        const group = new THREE.Group();
        group.position.set(side * .25 * b, hip, 0);
        actor.add(group);
        const shorts = ['runner', 'hoodie', 'skirt'].includes(c.costume);
        box(group, 'leg', [.31 * b, .56 * l, .34 * b], [0, -.30 * l, 0], shorts ? c.skin : c.pants);
        box(group, 'bottoms', [.39 * b, (shorts ? .29 : .58) * l, .43 * b], [0, -(shorts ? .13 : .29) * l, 0], c.pants);
        if (shorts)
            box(group, 'sport sock', [.33 * b, .22 * l, .37 * b], [0, -.51 * l, 0], '#fff4e5');
        const boot = ['armor', 'suit', 'captain'].includes(c.costume);
        box(group, 'chunky sneaker', [.46 * b, (boot ? .32 : .24) * l, .70 * b], [0, -.61 * l, .13 * b], c.shoes);
        box(group, 'sneaker sole', [.49 * b, .09 * l, .73 * b], [0, -.735 * l, .14 * b], '#fff3df');
        box(group, 'shoe toe cap', [.47 * b, .13 * l, .23 * b], [0, -.60 * l, .39 * b], c.accent);
        for (const y of [-.50, -.56])
            box(group, 'laces', [.22 * b, .035, .04], [0, y * l, .493 * b], c.pants);
        return group;
    }
    const leftLeg = leg(-1), rightLeg = leg(1);
    const head = new THREE.Group();
    head.position.y = headY;
    head.scale.setScalar(h);
    actor.add(head);
    box(head, 'voxel head', [1.04, .96, .90], [0, 0, 0], c.skin);
    const coveredEars = ['helmet', 'robot'].includes(c.headwear) || c.accessory === 'headphones' || ['bob', 'puff', 'buns'].includes(c.hair);
    if (!coveredEars)
        for (const side of [-1, 1])
            box(head, 'ear', [.14, .25, .26], [side * .53, -.06, 0], c.skin);
    const robot = c.headwear === 'robot';
    if (robot)
        box(head, 'robot face screen', [.94, .70, .06], [0, -.015, .474], '#203b55');
    const ink = robot ? c.accent : '#29263e', faceZ = robot ? .521 : .469;
    const faceBox = (name, size, pos, color, rotation = 0) => box(head, name, size, [pos[0], pos[1], faceZ + pos[2]], color, rotation);
    function openEye(side) {
        faceBox('bright eye', [.15, .21, .035], [side * .235, .065, 0], ink);
        faceBox('eye sparkle', [.052, .065, .018], [side * .235 - .025, .12, .025], '#ffffff');
    }
    for (const side of [-1, 1]) {
        if (c.face === 'happy') {
            faceBox('happy eye arch', [.13, .055, .035], [side * .235, .10, 0], ink);
            for (const offset of [-.075, .075])
                faceBox('happy eye corner', [.045, .075, .035], [side * .235 + offset, .06, 0], ink);
        }
        else if (c.face === 'sleepy' || (c.face === 'wink' && side === 1)) {
            const y = c.face === 'sleepy' ? .035 : .08;
            faceBox('expression eye', [.19, .055, .035], [side * .235, y, 0], ink, c.face === 'sleepy' ? 0 : side * .22);
        }
        else
            openEye(side);
        faceBox('eyebrow', [.15, .045, .03], [side * .235, .265, 0], robot ? c.accent : c.hairColor, c.face === 'wow' ? side * .2 : -side * .10);
        faceBox('blush', [.17, .08, .025], [side * .365, -.13, 0], robot ? '#ec8dc1' : '#ee8d98');
    }
    if (c.face === 'wow') {
        faceBox('surprised mouth', [.14, .18, .04], [0, -.23, 0], ink);
        faceBox('mouth glint', [.06, .06, .02], [0, -.26, .03], '#faabb6');
    }
    else if (c.face === 'happy') {
        faceBox('open smile', [.27, .16, .04], [0, -.22, 0], ink);
        faceBox('tooth', [.23, .045, .02], [0, -.16, .03], '#fff8ed');
        faceBox('tongue', [.13, .055, .02], [0, -.265, .03], '#f699b8');
    }
    else {
        faceBox('smile base', [.15, .045, .035], [0, -.23, 0], ink);
        if (c.face !== 'sleepy')
            faceBox('smile corner', [.045, .075, .035], [.095, -.20, 0], ink);
    }
    function glasses(color) {
        for (const side of [-1, 1]) {
            faceBox('glasses lens', [.39, .28, .08], [side * .24, .07, .065], color);
            faceBox('lens shine', [.12, .04, .025], [side * .24 - .07, .13, .12], '#b9f5f2', -.32);
        }
        faceBox('glasses bridge', [.14, .055, .08], [0, .08, .065], c.accent);
    }
    if (c.accessory !== 'visor' && (c.face === 'cool' || c.accessory === 'glasses'))
        glasses('#303150');
    // A separate hair group retains recognizable bangs even underneath headwear.
    if (c.hair !== 'none') {
        const hair = new THREE.Group();
        hair.name = 'hair';
        head.add(hair);
        const enclosed = ['helmet', 'robot'].includes(c.headwear);
        box(hair, 'hair crown', [1.09, .24, .96], [0, .51, -.025], c.hairColor);
        box(hair, 'back hair', [1.06, .53, .20], [0, .22, -.43], c.hairColor);
        const lock = (name, size, pos, angle = 0) => box(hair, name, size, pos, c.hairColor, angle);
        if (c.hair === 'short') {
            for (const x of [-.33, 0, .33])
                lock('crop fringe', [.28, .20, .18], [x, .37, .45]);
        }
        else if (c.hair === 'spiky') {
            for (const [x, y] of [[-.39, .69], [-.08, .84], [.24, .75], [.45, .64]])
                lock('big pixel spike', [.28, .43, .66], [x, y, -.04], -x * .8);
            lock('spike fringe', [.28, .27, .16], [-.28, .33, .47], -.3);
        }
        else if (c.hair === 'bob') {
            for (const side of [-1, 1])
                lock('bob side', [.25, .77, .88], [side * .52, .03, -.03]);
            lock('bob fringe', [.93, .22, .22], [0, .35, .45]);
        }
        else if (c.hair === 'swept') {
            lock('swept quiff', [.79, .34, .84], [-.23, .62, .07], -.15);
            lock('side fringe', [.36, .40, .20], [-.35, .27, .48], -.20);
            lock('side lock', [.18, .48, .60], [.52, .15, -.07]);
        }
        else if (c.hair === 'puff') {
            for (const [x, y, z, s] of [[-.48, .48, 0, .55], [.48, .48, 0, .55], [-.25, .74, -.12, .65], [.26, .79, -.13, .6], [0, .54, .32, .6], [-.51, .15, -.15, .42], [.51, .15, -.15, .42]])
                lock('cloud puff', [s, s * .85, s], [x, y, z]);
        }
        else if (c.hair === 'buns') {
            for (const side of [-1, 1]) {
                lock('side bun', [.50, .51, .53], [side * .69, .50, -.03]);
                box(hair, 'bun ribbon', [.55, .10, .55], [side * .69, .50, -.03], c.accent);
                lock('face framing lock', [.16, .51, .28], [side * .48, .13, .30]);
            }
            lock('bangs', [.8, .19, .2], [0, .36, .45]);
        }
        else if (c.hair === 'ponytail') {
            lock('high ponytail', [.44, .52, .48], [.20, .79, -.49], -.18);
            lock('pony tail tip', [.42, .57, .40], [.27, .48, -.74], -.20);
            box(hair, 'pony tie', [.48, .13, .49], [.20, .77, -.49], c.accent);
            lock('side bangs', [.44, .22, .19], [-.24, .35, .45], -.12);
        }
        // Fit in head-local coordinates, before any head scale or animation. Keep
        // the selected style in config so taking off a hat restores its silhouette.
        const capped = ['cap', 'beanie'].includes(c.headwear);
        for (const child of [...hair.children]) {
            const mesh = child;
            const fringe = /fringe|bangs/.test(mesh.name);
            if (enclosed && !fringe) {
                hair.remove(mesh);
                continue;
            }
            if (fringe) {
                // Reserve the eye/brow area, including the top of glasses and visors.
                mesh.rotation.z = 0;
                const top = mesh.position.y + mesh.scale.y / 2;
                const bottom = .31;
                mesh.scale.y = Math.max(.06, top - bottom);
                mesh.position.y = bottom + mesh.scale.y / 2;
                if (enclosed) {
                    mesh.scale.x = Math.min(mesh.scale.x, .92);
                    mesh.position.x = THREE.MathUtils.clamp(mesh.position.x, -.46 + mesh.scale.x / 2, .46 - mesh.scale.x / 2);
                    mesh.scale.y = .03;
                    mesh.position.y = .325;
                }
            }
            if (mesh.name === 'bob side' || mesh.name === 'face framing lock') {
                mesh.position.x = Math.sign(mesh.position.x) * (.50 + mesh.scale.x / 2);
            }
            if (capped) {
                // Tuck upper volume beneath the shell, without scaling the face fringe.
                if (!fringe && mesh.position.y > .3) {
                    mesh.rotation.z = 0;
                    mesh.scale.y *= .24;
                    mesh.position.y = .30 + (mesh.position.y - .30) * .24;
                    mesh.scale.x = Math.min(mesh.scale.x, 1.08);
                    mesh.position.x = THREE.MathUtils.clamp(mesh.position.x, -.54 + mesh.scale.x / 2, .54 - mesh.scale.x / 2);
                    mesh.scale.z = Math.min(mesh.scale.z, .96);
                    mesh.position.z = THREE.MathUtils.clamp(mesh.position.z, -.49 + mesh.scale.z / 2, .47 - mesh.scale.z / 2);
                }
            }
        }
    }
    // Bounds are measured without the animated parent transform.
    const localBounds = (object) => {
        object.updateMatrixWorld(true);
        const bounds = new THREE.Box3();
        const inverse = head.matrixWorld.clone().invert();
        object.traverse(o => {
            if (o instanceof THREE.Mesh)
                bounds.union(new THREE.Box3(new THREE.Vector3(-.5, -.5, -.5), new THREE.Vector3(.5, .5, .5)).applyMatrix4(inverse.clone().multiply(o.matrixWorld)));
        });
        return bounds;
    };
    const hairBounds = head.getObjectByName('hair') ? localBounds(head.getObjectByName('hair')) : new THREE.Box3(new THREE.Vector3(-.52, -.48, -.45), new THREE.Vector3(.52, .48, .45));
    const headwear = new THREE.Group();
    headwear.name = 'headwear';
    head.add(headwear);
    const headBox = (name, size, pos, color, rotation = 0) => box(headwear, name, size, pos, color, rotation);
    switch (c.headwear) {
        case 'headband':
            headBox('sport headband', [1.16, .14, 1.0], [0, .36, 0], c.accent);
            headBox('headband badge', [.19, .14, .035], [.18, .36, .52], c.shirt);
            if (c.costume === 'ninja')
                for (const side of [-1, 1])
                    headBox('headband tails', [.18, .57, .13], [.52 + side * .08, .04, -.48], c.accent, side * .4);
            break;
        case 'cap':
            headBox('cap dome', [1.16, .30, 1.06], [0, .59, -.01], c.shirt);
            headBox('cap brim', [1.20, .09, .47], [0, .43, .58], c.pants);
            headBox('cap badge', [.23, .18, .045], [0, .58, .54], c.accent);
            break;
        case 'beanie':
            headBox('beanie', [1.18, .40, 1.06], [0, .63, 0], c.accent);
            headBox('beanie cuff', [1.22, .17, 1.1], [0, .42, 0], c.shirt);
            headBox('beanie pom', [.32, .26, .32], [.12, .96, 0], c.shirt);
            headBox('beanie label', [.27, .15, .035], [.25, .45, .57], '#fff3df');
            break;
        case 'helmet':
            headBox('helmet top', [1.28, .31, 1.15], [0, .51, -.04], c.shirt);
            for (const side of [-1, 1]) {
                headBox('helmet rail', [.17, .93, 1.1], [side * .60, -.06, -.04], c.shirt);
                headBox('helmet ear panel', [.14, .33, .48], [side * .73, .03, 0], c.accent);
            }
            headBox('helmet chin', [1.28, .16, 1.13], [0, -.50, 0], c.shirt);
            headBox('helmet top stripe', [.27, .33, 1.18], [0, .52, -.04], c.accent);
            break;
        case 'bunny':
            for (const side of [-1, 1]) {
                const ear = new THREE.Group();
                ear.position.set(side * .32, .55, -.05);
                ear.rotation.z = -side * .11;
                headwear.add(ear);
                box(ear, 'long bunny ear', [.29, .91, .27], [0, .46, 0], '#fff3ed');
                box(ear, 'pink inner ear', [.14, .66, .045], [0, .48, .16], c.shirt);
                box(ear, 'ear tip', [.23, .12, .25], [0, .96, 0], '#fff3ed');
            }
            break;
        case 'cat':
        case 'fox':
            for (const side of [-1, 1]) {
                const fox = c.headwear === 'fox';
                headBox('animal ear', [fox ? .36 : .32, fox ? .47 : .30, .35], [side * .46, fox ? .76 : .69, -.04], fox ? c.shirt : c.hairColor, -side * .22);
                headBox('ear tip', [.22, fox ? .20 : .12, .32], [side * (fox ? .52 : .49), fox ? 1.02 : .87, -.04], fox ? c.pants : c.hairColor, -side * .22);
                headBox('inner ear', [.18, fox ? .27 : .16, .045], [side * .46, fox ? .78 : .70, .17], c.accent, -side * .22);
            }
            break;
        case 'robot':
            headBox('robot brow', [1.19, .22, 1.04], [0, .50, -.02], c.shirt);
            for (const side of [-1, 1])
                headBox('robot ear', [.25, .38, .38], [side * .64, .03, -.02], c.shirt);
            headBox('antenna stalk', [.08, .35, .08], [.27, .76, 0], c.pants);
            headBox('signal cube', [.24, .22, .22], [.27, .99, 0], c.accent);
            break;
        case 'crown':
            headBox('crown band', [1.0, .17, .91], [0, .64, 0], c.accent);
            for (const x of [-.36, 0, .36])
                headBox('crown point', [.19, x === 0 ? .43 : .31, .21], [x, .85, .34], c.accent);
            headBox('crown jewel', [.16, .17, .045], [0, .69, .48], c.shirt, Math.PI / 4);
            break;
        case 'sun':
            for (let i = 0; i < 8; i++) {
                const a = i * Math.PI / 4;
                headBox('sun ray', [.24, .39, .22], [Math.sin(a) * .76, .36 + Math.cos(a) * .76, -.29], c.shirt, -a);
            }
            headBox('sun headband', [1.15, .16, 1.04], [0, .34, 0], c.accent);
            break;
    }
    if (['crown', 'bunny', 'cat', 'fox'].includes(c.headwear)) {
        headwear.position.y = Math.max(0, hairBounds.max.y - .63);
    }
    // Wrap bands outside the fringe instead of letting a solid cube cut through it.
    if (['headband', 'sun'].includes(c.headwear)) {
        const band = headwear.getObjectByName(c.headwear === 'sun' ? 'sun headband' : 'sport headband');
        const bandBounds = new THREE.Box3();
        head.getObjectByName('hair')?.children.forEach(part => {
            const bounds = localBounds(part);
            if (bounds.min.y < .43 && bounds.max.y > .27)
                bandBounds.union(bounds);
        });
        const front = Math.max(.55, bandBounds.max.z + .025);
        const width = Math.max(.58, bandBounds.max.x + .04, -bandBounds.min.x + .04);
        band.scale.x = width * 2;
        band.scale.z = .08;
        band.position.z = front;
        for (const side of [-1, 1])
            headBox('band side', [.08, .14, front + .56], [side * width, .35, (front - .56) / 2], c.accent);
        headBox('band back', [width * 2, .14, .08], [0, .35, -.56], c.accent);
        const badge = headwear.getObjectByName('headband badge');
        if (badge)
            badge.position.z = front + .06;
        if (c.headwear === 'sun') {
            const radius = Math.max(.76, hairBounds.max.x + .16, hairBounds.max.y - .36 + .16);
            let i = 0;
            for (const ray of headwear.children.filter(o => o.name === 'sun ray')) {
                const a = i++ * Math.PI / 4;
                ray.position.set(Math.sin(a) * radius, .36 + Math.cos(a) * radius, -.29);
            }
        }
    }
    // Route the arch behind top ornaments (ears, antenna, pom), then measure
    // only geometry in that lane so headphones do not grow above bunny ears.
    localBounds(head);
    const headphoneZ = -.36, headphoneBounds = new THREE.Box3();
    head.traverse(part => {
        if (!(part instanceof THREE.Mesh))
            return;
        const bounds = localBounds(part);
        if (bounds.min.z < headphoneZ + .115 && bounds.max.z > headphoneZ - .115)
            headphoneBounds.union(bounds);
    });
    const trailing = new THREE.Group();
    body.add(trailing);
    // Leave room for the pack and its pocket throughout the small trailing sway.
    if (c.backpack)
        trailing.position.z = -.55;
    switch (c.accessory) {
        case 'headphones': {
            const width = Math.max(.66, headphoneBounds.max.x + .14, -headphoneBounds.min.x + .14);
            const top = Math.max(.73, headphoneBounds.max.y + .09);
            const z = headphoneZ;
            box(head, 'headphone arch', [width * 2 + .11, .12, .23], [0, top, z], c.pants);
            for (const side of [-1, 1]) {
                box(head, 'headphone stem', [.11, top - .06, .23], [side * width, (top + .06) / 2, z], c.pants);
                box(head, 'ear cushion', [.24, .47, .54], [side * width, .06, z], c.pants);
                box(head, 'ear cup', [.15, .35, .41], [side * (width + .17), .06, z], c.accent);
                box(head, 'ear cup badge', [.17, .15, .18], [side * (width + .20), .07, z + .04], c.shirt);
            }
            break;
        }
        case 'visor':
            faceBox('future visor', [.96, .28, .12], [0, .09, .12], '#36588c');
            faceBox('visor light strip', [.88, .055, .04], [0, .14, .20], c.accent);
            break;
        case 'scarf':
            box(body, 'scarf wrap', [.76, .22, .73], [0, .86, 0], c.accent);
            box(trailing, 'flying scarf', [.26, .17, 1.02], [.36, .85, -.66], c.accent, -.18);
            box(trailing, 'scarf tip', [.30, .20, .34], [.42, .76, -1.18], c.accent);
            break;
        case 'cape':
            box(trailing, 'cape shoulders', [1.02, .20, .16], [0, .75, -.39], c.accent);
            box(trailing, 'cape upper', [1.0, .58, .14], [0, .40, -.47], c.shirt);
            box(trailing, 'cape flare', [1.27, .50, .16], [0, -.08, -.60], c.shirt);
            box(trailing, 'cape trim', [1.30, .10, .18], [0, -.34, -.60], c.accent);
            break;
        case 'tail':
            box(trailing, 'fox tail base', [.39, .36, .66], [.38, .05, -.52], c.shirt);
            box(trailing, 'fox tail curl', [.47, .72, .42], [.66, .20, -.85], c.shirt, -.35);
            box(trailing, 'fox tail tip', [.43, .32, .40], [.79, .65, -.85], c.accent, -.35);
            break;
        case 'wings':
            for (const side of [-1, 1]) {
                box(trailing, 'cloud wing', [.62, .36, .19], [side * .62, .54, -.40], c.accent, -side * .32);
                box(trailing, 'wing tip', [.35, .27, .20], [side * .97, .75, -.40], '#f8f5ff', -side * .32);
                box(trailing, 'wing feather', [.44, .22, .21], [side * .72, .33, -.40], '#f8f5ff', -side * .32);
            }
            break;
    }
    if (c.backpack) {
        box(body, 'backpack', [.80, .73, .42], [0, .40, -.48], c.accent);
        box(body, 'pack pocket', [.51, .30, .16], [0, .25, -.76], c.shirt);
        for (const side of [-1, 1]) {
            box(body, 'pack strap', [.11, .70, .07], [side * .32, .47, .32], c.pants);
            box(body, 'side canister', [.24, .56, .32], [side * .51, .40, -.48], c.costume === 'suit' ? c.shirt : c.shoes);
        }
        box(body, 'bedroll', [1.02, .24, .34], [0, .87, -.48], c.pants);
    }
    let elapsed = 0;
    const update = (delta, motion) => {
        elapsed += Math.min(delta, .07);
        const speed = motion === 'run' ? 11 : motion === 'walk' ? 5.5 : motion === 'celebrate' ? 7 : 2;
        const wave = Math.sin(elapsed * speed), swing = motion === 'run' ? .8 : motion === 'walk' ? .43 : motion === 'celebrate' ? .22 : .035;
        leftLeg.rotation.x = wave * swing;
        rightLeg.rotation.x = -wave * swing;
        leftArm.rotation.x = -wave * swing;
        rightArm.rotation.x = wave * swing;
        leftArm.rotation.z = motion === 'celebrate' ? -2.05 : -.12;
        rightArm.rotation.z = motion === 'celebrate' ? 2.05 : .12;
        head.rotation.z = Math.sin(elapsed * 2.6) * (motion === 'idle' ? .025 : .065);
        actor.position.y = motion === 'run' ? .08 + Math.abs(wave) * .12 : motion === 'celebrate' ? Math.abs(wave) * .20 : motion === 'walk' ? Math.abs(wave) * .035 : Math.sin(elapsed * 2) * .015;
        actor.rotation.z = motion === 'celebrate' ? wave * .045 : 0;
        trailing.rotation.x = Math.sin(elapsed * speed) * .055;
    };
    let disposed = false;
    const dispose = () => { if (disposed)
        return; disposed = true; root.removeFromParent(); geometry.dispose(); materials.forEach(m => m.dispose()); };
    update(0, 'idle');
    return { root, actor, head, leftArm, rightArm, leftLeg, rightLeg, update, dispose };
}
