(() => {
  const { Engine, Render, Runner, Composite, Bodies, Body, World, Mouse, MouseConstraint, Events } = Matter;

  function computeScale(){ const base=0.92,w=innerWidth,h=innerHeight,k=Math.min(w/1440,h/900);return Math.max(0.60,Math.min(0.95,base*(0.9+0.6*k))); }
  let SCALE=computeScale();

  const FLOOR_THICK=80;
  const canvas=document.getElementById('scene');

  // Engine + Render (transparent background)
  const engine=Engine.create({ positionIterations:8, velocityIterations:6 });
  engine.gravity.y=0.85;
  const render=Render.create({
    canvas, engine,
    options:{
      width:innerWidth,
      height:innerHeight,
      pixelRatio:devicePixelRatio||1,
      background:'transparent',
      wireframes:false
    }
  });
  Render.run(render);

  const runner = Runner.create();
  Runner.run(runner, engine);

  // Map CSS size for correct mouse coords
  canvas.style.width  = innerWidth  + 'px';
  canvas.style.height = innerHeight + 'px';

  // Boundaries
  function buildWalls(){
    if(window._walls) Composite.remove(engine.world, window._walls);
    const w=innerWidth,h=innerHeight,T=FLOOR_THICK;
    const floor=Bodies.rectangle(w/2,h+T/2,w*2,T,{isStatic:true});
    const left =Bodies.rectangle(-T/2,h/2,T,h*2,{isStatic:true});
    const right=Bodies.rectangle(w+T/2,h/2,T,h*2,{isStatic:true});
    const ceil =Bodies.rectangle(w/2,-T/2,w*2,T,{isStatic:true});
    const walls=Composite.create({label:'walls'});
    Composite.add(walls,[floor,left,right,ceil]);
    World.add(engine.world,walls);
    window._walls=walls;
  }
  buildWalls();

  function rebuildInitialRow(){
    if (!initialBodies || !initialBodies.length) return;
    Composite.remove(engine.world, initialBodies);
    SCALE = computeScale();
    const center={ x:innerWidth/2, y:innerHeight*0.45 };
    initialBodies = brandmarkRowBaseline(center.x, center.y, SCALE, true);
    World.add(engine.world, initialBodies);
  }

  addEventListener('resize', () => {
    render.options.width = canvas.width = innerWidth*(devicePixelRatio||1);
    render.options.height = canvas.height = innerHeight*(devicePixelRatio||1);
    canvas.style.width = innerWidth + 'px';
    canvas.style.height = innerHeight + 'px';
    buildWalls();
    if (document.body.classList.contains('prestart')) {
      rebuildInitialRow();
    } else {
      SCALE = computeScale();
    }
  });

  // Pieces
  const tex={ L:'L.png', J:'J.png', O:'brandcircle.png', A:'brandtriangle.png' };
  const spriteDims = {
    L: { w: 240, h: 219 },
    A: { w: 245, h: 224 },
    J: { w: 100, h: 237 },
    O: { w: 300, h: 236 }
  };
  function piece(kind,x,y,s=SCALE,staticBody=false){
    const common={ restitution:0.26, friction:0.06, frictionAir:0.006,
      render:{ sprite:{ texture:tex[kind], xScale:s, yScale:s } }
    };
    let b;
    if(kind==='O') {
      b=Bodies.circle(x,y,(spriteDims.O.w/2)*s,common);
    } else if(kind==='A') {
      const radius=(spriteDims.A.h*2/3)*s; // approx triangle height alignment
      b=Bodies.polygon(x,y,3,radius,common);
    } else {
      b=Bodies.rectangle(x,y,spriteDims[kind].w*s,spriteDims[kind].h*s,{...common});
    }
    if(staticBody) b.isStatic=true;
    return b;
  }

  function brandmarkRowBaseline(xCenter, baselineY, scale=SCALE, staticBodies=false){
    const order=['L','A','J','O'], gap=36;
    const widths={
      L:spriteDims.L.w*scale,
      A:spriteDims.A.w*scale,
      J:spriteDims.J.w*scale,
      O:spriteDims.O.w*scale
    };
    const heights={
      L:spriteDims.L.h*scale,
      A:spriteDims.A.h*scale,
      J:spriteDims.J.h*scale,
      O:spriteDims.O.h*scale
    };
    let total=0;
    order.forEach((k,i)=>{ total+=widths[k]; if(i<order.length-1) total+=gap; });
    let cursor=xCenter-total/2,bodies=[];
    order.forEach((k,i)=>{
      const w=widths[k]; const h=heights[k];
      bodies.push(piece(k,cursor+w/2,baselineY-h/2,scale,staticBodies));
      cursor+=w+(i<order.length-1?gap:0);
    });
    return bodies;
  }

  const center={ x:innerWidth/2, y:innerHeight*0.45 };
  let initialBodies=brandmarkRowBaseline(center.x, center.y, SCALE, true);
  World.add(engine.world, initialBodies);

  // === Draggable ===
  const mouse = Mouse.create(render.canvas);
  mouse.pixelRatio = render.options.pixelRatio || (devicePixelRatio || 1);
  const mc = MouseConstraint.create(engine, {
    mouse,
    constraint: {
      stiffness: 0.9,
      angularStiffness: 1.0,
      damping: 0.15,
      render: { visible: false }
    }
  });
  World.add(engine.world, mc);
  render.mouse = mouse;

  // Allow page scroll on wheel/trackpad over canvas
  if (mouse.element && mouse.mousewheel) {
    mouse.element.removeEventListener('mousewheel', mouse.mousewheel);
    mouse.element.removeEventListener('wheel', mouse.mousewheel);
  }
  render.canvas.addEventListener('wheel', () => {}, { passive: true });

  /* ========= Helper Bubbles ========= */
  const cursorHint = document.getElementById('cursorHint');
  const dragHint   = document.getElementById('dragHint');
  let cursorHintVisible = false;
  let started=false, spawnTimer=null;
  let dragHintTimer = null;
  let dragHintAutoHide = null;

  function setBubblePos(el, x, y){
    el.style.left = x + 'px';
    el.style.top  = y + 'px';
  }

  function lettersBBox(){
    if (!initialBodies || !initialBodies.length) return null;
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for (const b of initialBodies){
      const fb = b.bounds || { min:{x:b.position.x-90,y:b.position.y-110}, max:{x:b.position.x+90,y:b.position.y+110} };
      if (fb.min.x < minX) minX = fb.min.x;
      if (fb.min.y < minY) minY = fb.min.y;
      if (fb.max.x > maxX) maxX = fb.max.x;
      if (fb.max.y > maxY) maxY = fb.max.y;
    }
    const pad = 14;
    return { minX:minX-pad, minY:minY-pad, maxX:maxX+pad, maxY:maxY+pad };
  }

  function isOverLetters(x,y){
    const bb = lettersBBox();
    if (!bb) return false;
    return x>=bb.minX && x<=bb.maxX && y>=bb.minY && y<=bb.maxY;
  }

  function onMouseMovePrestart(e){
    if (!document.body.classList.contains('prestart')) return;
    const x = e.clientX, y = e.clientY;

    if (!cursorHintVisible){
      cursorHint.style.display = 'block';
      requestAnimationFrame(()=>cursorHint.classList.add('show'));
      cursorHintVisible = true;
    }
    setBubblePos(cursorHint, x, y);
    cursorHint.textContent = isOverLetters(x, y) ? 'click here!' : 'click the letters!';
  }
  window.addEventListener('mousemove', onMouseMovePrestart, { passive:true });

  function hideCursorHint(){
    if (!cursorHintVisible) return;
    cursorHint.classList.remove('show');
    setTimeout(()=>{ cursorHint.style.display='none'; }, 160);
    cursorHintVisible = false;
  }

  function onMouseMoveDragHint(e){
    if (!dragHintIsActive()) return;
    setBubblePos(dragHint, e.clientX, e.clientY);
  }
  function dragHintIsActive(){
    return dragHint.style.display !== 'none' && dragHint.classList.contains('show');
  }

  function showDragHintSoon(){
    clearTimeout(dragHintTimer);
    dragHintTimer = setTimeout(() => {
      dragHint.style.display = 'block';
      setBubblePos(dragHint, innerWidth * 0.5, innerHeight * 0.6);
      requestAnimationFrame(()=>dragHint.classList.add('show'));
      window.addEventListener('mousemove', onMouseMoveDragHint, { passive:true });
      clearTimeout(dragHintAutoHide);
      dragHintAutoHide = setTimeout(hideDragHint, 6000);
    }, 600);
  }
  function hideDragHint(){
    dragHint.classList.remove('show');
    clearTimeout(dragHintAutoHide);
    setTimeout(()=>{
      dragHint.style.display='none';
      window.removeEventListener('mousemove', onMouseMoveDragHint);
    }, 160);
  }

  Matter.Events.on(mc, "startdrag", () => { 
    canvas.style.touchAction = "none"; 
    hideDragHint(); 
  });
  Matter.Events.on(mc, "enddrag",   () => { canvas.style.touchAction = "pan-y"; });

  Matter.Events.on(mc, "enddrag", e => {
    if (e.body) {
      const v = e.body.velocity;
      Body.setVelocity(e.body, { x: v.x * 1.25, y: v.y * 1.25 });
    }
  });

  // Spawner
  const kinds=['L','A','J','O']; let kindIdx=0;
  const nextKind=()=>kinds[(kindIdx++)%kinds.length];
  function spawn(){
    const kind=nextKind();
    const b=piece(kind,Math.random()*innerWidth,innerHeight*0.1,SCALE,false);
    World.add(engine.world,b);
  }

  // Start
  const START_DELAY_MS = 300;
  const HERO_FADE_DELAY_MS = 1000;
  function start() {
    if (started) return;
    started = true;
    document.body.classList.add('lock-scroll');
    document.body.classList.remove('prestart');

    hideCursorHint();
    const btn = document.getElementById('startBtn');
    if (btn) btn.remove();

    setTimeout(() => {
      initialBodies.forEach(b => Body.setStatic(b, false));

      spawnTimer = setInterval(spawn, 140);
      setTimeout(() => { clearInterval(spawnTimer); spawnTimer = null; }, 4200);

      showDragHintSoon();
    }, START_DELAY_MS);

    setTimeout(() => {
      document.body.classList.add('started');
      document.body.classList.remove('lock-scroll');
    }, HERO_FADE_DELAY_MS);
  }

  document.getElementById('startBtn').addEventListener('click', start);
  canvas.addEventListener('pointerdown', () => { if (!started) start(); });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  /* ========= Parallax (clamped and stable) ========= */
  const speeds = [0.08, 0.10, 0.12];   // gentler
  const maxShift = 12;                 // clamp to ±12px
  const parallaxCards = Array.from(document.querySelectorAll('.card.parallax')).slice(0, 3);

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function updateParallax() {
    if (reduceMotion) return;
    const vh = innerHeight;
    for (let i = 0; i < parallaxCards.length; i++) {
      const card = parallaxCards[i];
      const rect = card.getBoundingClientRect();
      const centerOffset = (rect.top + rect.height / 2) - (vh / 2);
      let translateY = centerOffset * speeds[i];
      // clamp
      if (translateY >  maxShift) translateY =  maxShift;
      if (translateY < -maxShift) translateY = -maxShift;
      const thumb = card.querySelector('.thumb');
      if (thumb) thumb.style.setProperty('--py', `${translateY.toFixed(1)}px`);
    }
  }

  let ticking = false;
  function onScrollOrResize() {
    if (!ticking) {
      requestAnimationFrame(() => { updateParallax(); ticking = false; });
      ticking = true;
    }
  }
  addEventListener('scroll', onScrollOrResize, { passive: true });
  addEventListener('resize', onScrollOrResize);
  updateParallax();

  /* ========= Reveal-on-scroll ========= */
  const revealEls = document.querySelectorAll('.reveal');
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    }
  }, { threshold: 0.1, rootMargin: '0px 0px -10% 0px' });
  revealEls.forEach(el => io.observe(el));

  /* ========= Push shapes back as soon as the page scrolls ========= */
  function updateCanvasMode() {
    const atTop = (window.scrollY || document.documentElement.scrollTop) < 2;
    document.body.classList.toggle('show-work', !atTop);
  }
  addEventListener('scroll', () => requestAnimationFrame(updateCanvasMode), { passive: true });
  addEventListener('resize', updateCanvasMode);
  updateCanvasMode();
})();
