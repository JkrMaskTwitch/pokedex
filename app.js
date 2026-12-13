// Mask Pokédex: muestra las capturas de cada entrenador.
// catalogo.js (window.CATALOGO) lo crea 6_generar_web.ps1; capturas.js (window.CAPTURAS) lo sube 7_subir_web.ps1.
(function () {
  'use strict';
  const CAT = window.CATALOGO;
  const app = document.getElementById('app');
  const entrada = document.getElementById('entrada');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NOMBRES = { normal: 'Normal', shiny: 'Shiny', regional: 'Regional', forma: 'Formas', mega: 'Mega', gigamax: 'Gigamax', dominante: 'Dominante' };
  const ORDEN = ['normal', 'shiny', 'regional', 'forma', 'mega', 'gigamax', 'dominante'];

  // Pestañas: cada una es una lista de {clave, nombre, dex, hoja, idx, anim}
  const TABS = {};
  for (const c of CAT.cats) {
    TABS[c.id] = c.items.map((it, i) => ({ clave: it[0], nombre: it[1], dex: it[2], hoja: c.id, idx: i, anim: it[4] }));
  }
  TABS.shiny = [];
  for (const c of CAT.cats) c.items.forEach((it, i) => { if (it[3] === 1) TABS.shiny.push({ clave: it[0], nombre: it[1], dex: it[2], hoja: c.id + '_shiny', idx: i, anim: it[5] }); });
  const tabs = ORDEN.filter(t => TABS[t] && TABS[t].length);

  let datos = null, combates = [], estado = { tab: 'normal', filtro: 'todos', medalla: '', texto: '' };

  // Carga un .js de datos sin caché (los datos cambian a menudo)
  function cargarJs(nombre) {
    return new Promise(ok => {
      const s = document.createElement('script');
      s.src = nombre + '?t=' + Date.now();
      s.onload = () => { s.remove(); ok(true); };
      s.onerror = () => { s.remove(); ok(false); };
      document.body.appendChild(s);
    });
  }
  async function cargarCombates() { await cargarJs('combates.js'); combates = Array.isArray(window.COMBATES) ? window.COMBATES : []; }
  // Repositorio de GitHub de esta web (usuario.github.io/repo): de ahí se leen los combates recién subidos, sin esperar a Pages
  const repoWeb = () => { const m = location.hostname.match(/^([^.]+)\.github\.io$/i), r = location.pathname.split('/')[1]; return m && r ? m[1] + '/' + r : ''; };
  let repoFalla = false;
  async function combatesDelRepo() {
    const repo = repoWeb(); if (!repo || repoFalla) return false;
    try {
      const r = await fetch(`https://api.github.com/repos/${repo}/contents/combates.js`, { headers: { Accept: 'application/vnd.github.raw' }, cache: 'no-store' });
      if (!r.ok) { if (r.status === 403 || r.status === 429) repoFalla = true; return false; }
      const txt = (await r.text()).trim().replace(/^window\.COMBATES\s*=\s*/, '').replace(/;\s*$/, '');
      const lista = JSON.parse(txt); if (!Array.isArray(lista)) return false;
      combates = lista; return true;
    } catch (e) { return false; }
  }
  async function cargarCapturas() {
    await Promise.all([cargarJs('capturas.js'), cargarCombates()]);
    datos = window.CAPTURAS || { e: {} };
    iniciar();
  }

  // Pokémon del catálogo por su clave (para la imagen)
  function pokePorClave(clave) {
    for (const t of tabs) { if (t === 'shiny') continue; const p = TABS[t].find(x => String(x.clave) === String(clave)); if (p) return p; }
    return null;
  }
  function sprite(p, clase) {
    if (!p) return `<div class="img ${clase || ''} vacio"></div>`;
    const cel = CAT.celda, cols = CAT.columnas;
    return `<div class="img ${clase || ''}" style="background-image:url(img/${p.hoja}.jpg);background-position:-${(p.idx % cols) * cel}px -${Math.floor(p.idx / cols) * cel}px"></div>`;
  }
  // Imagen grande animada (acompañante y combate); hasta que carga el gif (o si no hay) se ve la miniatura
  function spriteAnim(p) {
    if (!p || !p.anim) return sprite(p, 'grande');
    const src = 'anim/' + p.anim.split('/').map(encodeURIComponent).join('/') + '.gif';
    return `<div class="anim-grande">${sprite(p, 'grande')}<img src="${src}" alt="${esc(p.nombre)}" onload="this.parentNode.classList.add('lista')" onerror="this.remove()"></div>`;
  }
  const fecha = s => { const f = new Date(s); return isNaN(f) ? '' : f.toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }); };
  const enlaceE = u => `<a href="?e=${encodeURIComponent(u)}" data-e="${esc(u)}">@${esc(u)}</a>`;
  const barra = (v, max, clase) => `<span class="barra-vida ${clase || ''}"><i style="width:${max > 0 ? Math.max(0, Math.min(100, 100 * v / max)).toFixed(1) : 0}%"></i></span>`;
  // Medallas de cada Pokémon según su nivel (igual que PKX_MEDALLA en 4_generar_deck.ps1). Al 100: Maestría y premio.
  const MEDALLAS = [[100, '🏆', 'Maestría'], [75, '💎', 'Diamante'], [50, '🥇', 'Oro'], [25, '🥈', 'Plata'], [10, '🥉', 'Bronce']];
  const medalla = nv => MEDALLAS.find(m => nv >= m[0]) || null;
  const siguienteMedalla = nv => [...MEDALLAS].reverse().find(m => nv < m[0]) || null;
  function medallero(login) {   // cuántos Pokémon tiene con cada medalla (de Maestría a Bronce)
    const r = MEDALLAS.map(() => 0), nv = (datos.e[login] && datos.e[login].nv) || {};
    for (const k in nv) { const i = MEDALLAS.findIndex(m => nv[k] >= m[0]); if (i >= 0) r[i]++; }
    return r;
  }
  // Clase del borde de cada Pokémon según su medalla (med-bronce, med-plata, med-oro, med-diamante, med-maestria)
  const claseMedalla = nv => { const m = medalla(nv); return m ? ' med-' + m[2].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') : ''; };
  // Desplegables de la rejilla: qué mostrar (todos / capturados / me faltan) y, en la Pokédex de un entrenador, por medalla
  function htmlFiltros(conMedallas, textos) {
    const op = (v, t, actual) => `<option value="${v}"${v === actual ? ' selected' : ''}>${t}</option>`;
    const mostrar = `<label class="desp"><span>Mostrar</span><select id="filtroMostrar">${op('todos', 'Todos', estado.filtro)}${op('tiene', textos[0], estado.filtro)}${op('falta', textos[1], estado.filtro)}</select></label>`;
    const rangos = { 'Maestría': '100', 'Diamante': '75–99', 'Oro': '50–74', 'Plata': '25–49', 'Bronce': '10–24' };
    const maestrias = conMedallas ? `<label class="desp"><span>Maestrías</span><select id="filtroMedalla">${op('', 'Todas', estado.medalla)}${op('con', 'Con alguna medalla', estado.medalla)}${
      MEDALLAS.map(m => op(m[2], `${m[1]} ${m[2]} (nivel ${rangos[m[2]]})`, estado.medalla)).join('')}</select></label>` : '';
    return `<div class="filtros">${mostrar}${maestrias}
        <input id="filtroTexto" type="search" placeholder="Buscar por nombre o número" value="${esc(estado.texto)}"></div>`;
  }
  function escucharFiltros(repintar) {
    document.getElementById('filtroMostrar').addEventListener('change', ev => { estado.filtro = ev.target.value; repintar(); });
    const med = document.getElementById('filtroMedalla');
    if (med) med.addEventListener('change', ev => { estado.medalla = ev.target.value; if (estado.medalla) estado.filtro = 'todos'; document.getElementById('filtroMostrar').value = estado.filtro; repintar(); });
    document.getElementById('filtroTexto').addEventListener('input', ev => { estado.texto = ev.target.value; repintar(); });
  }
  const htmlMedallero = r => `<span class="medallero">${MEDALLAS.map((m, i) => r[i] ? `<span title="${r[i]} con medalla de ${m[2]}">${m[1]} ${r[i]}</span>` : '').join('')}</span>`;
  function enlacesInternos(raiz) {
    raiz.querySelectorAll('a[data-e]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); estado.tab = 'normal'; ir(a.dataset.e); }));
    raiz.querySelectorAll('a[data-c]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); irA('?c=' + a.dataset.c); }));
    raiz.querySelectorAll('a[data-dir]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); estado.texto = ''; estado.filtro = 'todos'; estado.medalla = ''; irA('?pokedex=directo'); }));
    raiz.querySelectorAll('a[data-mia]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); irA('?pokedex'); }));
    raiz.querySelectorAll('a[data-combates]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); irA('?combates'); }));
  }
  function irA(q, sinSubir) { const u = new URL(location.href); u.search = q; u.hash = ''; history.pushState(null, '', u); ruta(); if (!sinSubir) window.scrollTo(0, 0); }
  // Quién es el que mira: se recuerda al buscar su nombre o al entrar desde el enlace del chat
  const recordado = () => { try { return localStorage.getItem('pkx_yo') || ''; } catch (e) { return ''; } };
  const recordar = l => { try { if (l) localStorage.setItem('pkx_yo', l); } catch (e) { } };

  function capturasDe(login) {
    const e = datos.e[login]; const r = {};
    for (const t of tabs) r[t] = new Set(e && e.c[t] ? e.c[t].map(String) : []);
    return r;
  }
  function contar(login) {
    const c = capturasDe(login); let total = 0;
    for (const t of tabs) { if (t === 'shiny') continue; total += TABS[t].filter(p => c[t].has(p.clave)).length; }
    return { total, shiny: TABS.shiny.filter(p => c.shiny.has(p.clave)).length };
  }

  function iniciar() {
    const lista = document.getElementById('listaEntrenadores');
    lista.innerHTML = Object.keys(datos.e).sort().map(k => `<option value="${esc(datos.e[k].n || k)}">`).join('');
    if (datos.actualizado) {
      const f = new Date(datos.actualizado);
      document.getElementById('actualizado').textContent = 'Actualizado: ' + f.toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
    }
    window.addEventListener('popstate', ruta);
    document.querySelectorAll('.cabecera .nav a').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); estado.texto = ''; estado.filtro = 'todos'; estado.medalla = ''; irA(new URL(a.href).search); }));
    const e0 = (new URLSearchParams(location.search).get('e') || '').trim().replace(/^@/, '').toLowerCase();
    if (e0 && datos.e[e0]) recordar(e0);
    ruta();
  }

  function ruta() {
    clearTimeout(esperaCombate); pararRepeticion();
    const p = new URLSearchParams(location.search);
    document.querySelectorAll('.cabecera .nav a').forEach(a => a.removeAttribute('aria-current'));
    if (p.has('c')) { marcarNav('combates'); verCombate(parseInt(p.get('c'), 10)); return; }
    if (p.has('combates')) { marcarNav('combates'); listaCombates(); return; }
    const e = (p.get('e') || '').trim().replace(/^@/, '');
    const t = p.get('d');
    estado.tab = t && tabs.includes(t) ? t : 'normal';
    if (p.has('pokedex')) {
      // Pestaña Pokédex: primero la del propio entrenador; la del directo es para investigar
      marcarNav('pokedex');
      if (p.get('pokedex') === 'directo') { entrada.value = ''; verPokedex(); return; }
      const yo = recordado();
      if (yo && datos.e[yo]) { const u = new URL(location.href); u.search = '?e=' + encodeURIComponent(yo); history.replaceState(null, '', u); entrada.value = yo; verEntrenador(yo); return; }
      entrada.value = ''; pedirNombre(); return;
    }
    if (e) { entrada.value = e; marcarNav(e.toLowerCase() === recordado() ? 'pokedex' : 'entrenadores'); verEntrenador(e.toLowerCase()); }
    else { entrada.value = ''; marcarNav('entrenadores'); portada(); }
  }
  function ir(login, tab) {
    const u = new URL(location.href);
    u.search = login ? '?e=' + encodeURIComponent(login) + (tab && tab !== 'normal' ? '&d=' + tab : '') : '';
    u.hash = '';
    history.pushState(null, '', u); ruta();
  }

  // Selector de arriba: la Pokédex del entrenador (primero) o la del directo
  function selectorDex(login, directo) {
    const yo = recordado(), quien = login || (yo && datos.e[yo] ? yo : '');
    const nom = quien ? (datos.e[quien] && datos.e[quien].n) || quien : '';
    const act = b => b ? ' aria-current="page"' : '';
    return `<div class="selector-dex">
      ${quien ? `<a href="?e=${encodeURIComponent(quien)}" data-e="${esc(quien)}"${act(!directo)}>📘 ${quien === yo ? 'Mi Pokédex' : 'Pokédex'} <small>@${esc(nom)}</small></a>`
        : `<a href="?pokedex" data-mia${act(!directo)}>📘 Mi Pokédex</a>`}
      <a href="?pokedex=directo" data-dir${act(directo)}>🌐 Pokédex del directo</a>
    </div>`;
  }
  // Pestaña Pokédex sin saber quién eres: pide el nombre
  function pedirNombre() {
    document.title = 'Mi Pokédex · Mask Pokédex';
    app.innerHTML = `<section class="portada pide-nombre">
      ${selectorDex()}
      <h1>Tu Pokédex</h1>
      <p>Escribe tu nombre de Twitch para ver los Pokémon que has capturado, tu acompañante y sus niveles.</p>
      <form id="formNombre" class="buscador grande" autocomplete="off">
        <input id="entradaNombre" type="search" placeholder="Tu nombre de Twitch" aria-label="Nombre de Twitch" list="listaEntrenadores">
        <button type="submit">Ver mi Pokédex</button>
      </form>
    </section>`;
    enlacesInternos(app);
    document.getElementById('formNombre').addEventListener('submit', ev => { ev.preventDefault(); entrada.value = document.getElementById('entradaNombre').value; buscar(); });
    document.getElementById('entradaNombre').focus();
  }

  // ---- Pokédex del directo: todos los Pokémon que se pueden capturar, por pestañas ----
  function verPokedex() {
    document.title = 'Pokédex · Mask Pokédex';
    // Cuántos entrenadores tiene cada Pokémon
    const veces = {}, cap = {};
    for (const t of tabs) veces[t] = new Map();
    for (const k of Object.keys(datos.e)) {
      const c = (datos.e[k] && datos.e[k].c) || {};
      for (const t of tabs) for (const x of new Set((c[t] || []).map(String))) veces[t].set(x, (veces[t].get(x) || 0) + 1);
    }
    for (const t of tabs) cap[t] = new Set(veces[t].keys());
    app.innerHTML = `<section class="entrenador pokedex-general">
      ${selectorDex(null, true)}
      <h1>Pokédex del directo</h1>
      <p class="resumen">Todos los Pokémon que se pueden capturar en el directo. En color, los que ya ha capturado algún entrenador (el número dice cuántos lo tienen).</p>
      <div class="pestanas" role="tablist">${tabs.map(t => {
        const n = TABS[t].filter(p => cap[t].has(p.clave)).length, de = TABS[t].length;
        return `<button class="pestana ${t === 'shiny' ? 'shiny' : ''}" role="tab" data-t="${t}" aria-selected="${t === estado.tab}">
          ${NOMBRES[t]}<span class="cuenta">${n} / ${de}</span><span class="barra"><i style="width:${(100 * n / de).toFixed(1)}%"></i></span></button>`;
      }).join('')}</div>
      ${htmlFiltros(false, ['Ya capturados', 'Nadie lo tiene'])}
      <div class="rejilla" id="rejilla"></div>
    </section>`;
    app.querySelectorAll('.pestana').forEach(b => b.addEventListener('click', () => irA('?pokedex=directo' + (b.dataset.t !== 'normal' ? '&d=' + b.dataset.t : ''), true)));
    escucharFiltros(() => pintar(null, cap, veces));
    enlacesInternos(app);
    pintar(null, cap, veces);
  }

  function portada() {
    document.title = 'Mask Pokédex';
    const filas = Object.keys(datos.e).map(k => ({ k, n: datos.e[k].n || k, ...contar(k) }))
      .filter(r => r.total + r.shiny > 0).sort((a, b) => b.total - a.total || b.shiny - a.shiny || a.n.localeCompare(b.n));
    // Medallero: primero quien tiene más Maestrías, luego más Diamantes, etc.
    const medallas = filas.map(r => ({ ...r, m: medallero(r.k) })).filter(r => r.m.some(x => x))
      .sort((a, b) => { for (let i = 0; i < MEDALLAS.length; i++) if (b.m[i] !== a.m[i]) return b.m[i] - a.m[i]; return a.n.localeCompare(b.n); });
    app.innerHTML = `<section class="portada">
      <h1>Entrenadores</h1>
      <p>${filas.length ? 'Busca tu nombre de Twitch o elige uno de la lista para ver su Pokédex.' : 'Aún no hay capturas registradas.'}</p>
      <div class="portada-cols">
        <div><h2>📘 Más capturas</h2>
        <ol class="ranking">${filas.map((r, i) => `<li><a href="?e=${encodeURIComponent(r.k)}" data-e="${esc(r.k)}">
          <span class="pos">${i + 1}</span><span>${esc(r.n)}</span>
          <span class="num">${r.total}${r.shiny ? `<small>✨ ${r.shiny}</small>` : ''}</span></a></li>`).join('')}</ol></div>
        <div><h2>🏅 Medallero</h2>
        <p class="ayuda">Cada Pokémon gana medallas al subir de nivel: 🥉 10 · 🥈 25 · 🥇 50 · 💎 75 · 🏆 100 (Maestría: ¡premio de una evolución!).</p>
        ${medallas.length ? `<ol class="ranking">${medallas.map((r, i) => `<li><a href="?e=${encodeURIComponent(r.k)}" data-e="${esc(r.k)}">
          <span class="pos">${i + 1}</span><span>${esc(r.n)}</span>
          <span class="num">${htmlMedallero(r.m)}</span></a></li>`).join('')}</ol>` : '<p class="aviso">Aún nadie tiene medallas. ¡Pon un acompañante y habla en el chat para subirlo de nivel!</p>'}</div>
      </div>
    </section>`;
    app.querySelectorAll('.ranking a').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); estado.tab = 'normal'; ir(a.dataset.e); }));
  }

  function verEntrenador(login) {
    const e = datos.e[login];
    if (!e) {
      document.title = 'Mask Pokédex';
      app.innerHTML = `<p class="aviso">No hay capturas de <b>${esc(login)}</b> todavía.<br>¡Canjea «Invocar un Pokemon» en el directo y lanza tu Pokéball!</p>`;
      return;
    }
    const nombre = e.n || login;
    document.title = nombre + ' · Mask Pokédex';
    const cap = capturasDe(login), tot = contar(login);
    // Acompañante (lo elige con !acompañante en el chat): nivel, experiencia y movimientos; y su último combate (el resto, en Combates)
    let acomp = '';
    if (e.a) {
      // e.ai = s_<clave> si el acompañante es el shiny (tiene su propio nivel)
      const esS = String(e.ai || '').startsWith('s_'), id = e.ai || e.a;
      const p = (esS && TABS.shiny.find(x => String(x.clave) === String(e.a))) || pokePorClave(e.a), ac = e.ac || {}, nv = ac.nv || (e.nv && e.nv[id]) || 1;
      if (p) {
        const movs = (ac.m || [null, null, null, null]).map((m, i) => m
          ? `<li><span class="pos">${i + 1}</span><b>${esc(m[0])}</b><small>${m[1] > 0 ? 'poder ' + m[1] : 'sin daño'}</small></li>`
          : `<li class="libre"><span class="pos">${i + 1}</span>hueco libre</li>`).join('');
        // Todos los movimientos que aprende subiendo de nivel (ac.ap = [[nivel, nombre, poder], ...], de 7_subir_web.ps1)
        const enUso = new Set((ac.m || []).filter(Boolean).map(m => m[0]));
        const aprende = (ac.ap || []).map(([lv, nom, pod]) => {
          const est = enUso.has(nom) ? ['usa', '✔ Lo usa'] : lv <= nv ? ['sabe', 'Puede aprender'] : ['bloq', '🔒 Nivel ' + lv];
          return `<li class="${est[0]}"><span class="lv">Nv. ${lv}</span><b>${esc(nom)}</b><small>${pod > 0 ? 'poder ' + pod : 'sin daño'}</small><span class="est">${est[1]}</span></li>`;
        }).join('');
        const nSabe = (ac.ap || []).filter(x => x[0] <= nv).length;
        const listaAprende = aprende ? `<div class="aprende">
            <h3>Movimientos que aprende <small>${nSabe} de ${(ac.ap || []).length} disponibles</small></h3>
            <ul>${aprende}</ul>
            <p class="ayuda">Los «Puede aprender» se los puedes poner con <code>!enseñar movimiento posición</code> en el chat (p. ej. <code>!enseñar ${esc(((ac.ap || []).find(x => x[0] <= nv && !enUso.has(x[1])) || (ac.ap || [])[0])[1])} 1</code>).</p>
          </div>` : '';
        acomp = `<div class="ficha-acomp${aprende ? ' con-aprende' : ''}" id="acompanante">
          ${esS ? sprite(p, 'grande') : spriteAnim(p)}
          <div class="datos">
            <div class="titulo"><span class="etq">★ Acompañante</span><b>${esc(p.nombre)}${esS ? ' ✨' : ''}</b></div>
            <div class="nivel-xp"><span class="nv">${medalla(nv) ? `<span title="Medalla de ${medalla(nv)[2]}">${medalla(nv)[1]}</span> ` : ''}Nivel ${nv}</span>
              ${ac.meta && nv < 100 ? `<span class="xp">Experiencia: ${10 * (ac.xp || 0)} de ${10 * ac.meta}</span>${barra(ac.xp || 0, ac.meta, 'xp')}` : ''}</div>
            ${nv < 100 ? '<p class="nota-xp">⏱ Gana <b>10 de experiencia por cada minuto</b> que hables en el chat. Escribir más veces en el mismo minuto no suma más: ¡no hace falta spamear!</p>' : ''}
            <p class="proxima">${nv >= 100 ? '🏆 ¡Maestría! Ha llegado al nivel máximo.'
              : `Próxima medalla: ${siguienteMedalla(nv)[1]} ${siguienteMedalla(nv)[2]} en el nivel ${siguienteMedalla(nv)[0]}${siguienteMedalla(nv)[0] === 100 ? ' (Maestría: ¡premio para tu Pokédex!)' : ''}`}</p>
            <ol class="movs">${movs}</ol>
            <p class="ayuda">En el chat: <code>!movimientos</code> · <code>!enseñar movimiento posición</code></p>
          </div>
          ${listaAprende}
        </div>`;
      }
    }
    const suyos = combates.filter(c => [c.a && c.a.u, c.b && c.b.u].map(x => String(x || '').toLowerCase()).includes(login)).slice(0, 1);
    const listaSuyos = suyos.length ? `<div class="combates-entrenador"><h2>Último combate</h2>${filasCombates(suyos, login)}<p class="ver-todos"><a href="?combates" data-combates>Ver todos los combates →</a></p></div>` : '';
    app.innerHTML = `<section class="entrenador">
      ${selectorDex(login)}
      <h1>${esc(nombre)}</h1>
      <p class="resumen">${tot.total} Pokémon capturados${tot.shiny ? ` · ${tot.shiny} shiny ✨` : ''}${medallero(login).some(x => x) ? ` · Medallas: ${htmlMedallero(medallero(login))}` : ''}</p>${acomp}${listaSuyos}
      <div class="pestanas" role="tablist">${tabs.map(t => {
        const n = TABS[t].filter(p => cap[t].has(p.clave)).length, de = TABS[t].length;
        return `<button class="pestana ${t === 'shiny' ? 'shiny' : ''}" role="tab" data-t="${t}" aria-selected="${t === estado.tab}">
          ${NOMBRES[t]}<span class="cuenta">${n} / ${de}</span><span class="barra"><i style="width:${(100 * n / de).toFixed(1)}%"></i></span></button>`;
      }).join('')}</div>
      ${htmlFiltros(true, ['Capturados', 'Me faltan'])}
      <div class="rejilla" id="rejilla"></div>
    </section>`;
    app.querySelectorAll('.pestana').forEach(b => b.addEventListener('click', () => { estado.tab = b.dataset.t; ir(login, estado.tab); }));
    escucharFiltros(() => pintar(login, cap));
    enlacesInternos(app);
    pintar(login, cap);
    // !acompañante / !movimientos enlazan a ...?e=usuario#acompanante: ir directo a la ficha
    if (location.hash === '#acompanante') { const fa = document.getElementById('acompanante'); if (fa) fa.scrollIntoView({ block: 'start' }); }
  }

  // ---- Combates ----------------------------------------------------------------
  let esperaCombate = 0, repeticion = 0;
  function marcarNav(n) { document.querySelectorAll('.cabecera .nav a').forEach(a => { if (a.dataset.nav === n) a.setAttribute('aria-current', 'page'); }); }
  const nombreDe = l => l.f && l.f !== l.n ? l.f : l.n;   // forma final (megaevolucionado...) si se transformó
  // Formas en combate: los que pueden transformarse con el 5 (l.p = 1: acompañante Mega, Gigamax o Dominante) empiezan en su
  // forma normal (l.n); en cada turno, t[i][4] / t[i][5] dicen si a / b está transformado (el Gigamax vuelve a la normal a
  // los 3 ataques). Combates antiguos, sin esos datos: siempre la forma final, como antes.
  const conFormas = c => (c.t || []).some(x => x.length > 5);
  const formaEn = (c, x, i) => !conFormas(c) ? 1 : i < 0 ? 0 : (Number(c.t[i][x === 'a' ? 4 : 5]) || 0);
  function pokePorNombre(nombre) {
    for (const t of tabs) { if (t === 'shiny') continue; const p = TABS[t].find(x => x.nombre === nombre); if (p) return p; }
    return null;
  }
  const pokeForma = (l, forma) => (l.p && !forma && pokePorNombre(l.n)) || pokePorClave(l.c);
  const nombreForma = (l, forma) => !conFormasL(l) ? nombreDe(l) : (forma && l.f ? l.f : l.n);
  const conFormasL = l => l._formas;
  // yo = el entrenador desde el que se mira (su página, o quien se ha buscado en este navegador). Si no ha luchado en ese
  // combate, se mira desde quien retó. Verde = he ganado; rojo = he perdido.
  function filasCombates(lista, yo) {
    yo = String(yo || '').toLowerCase();
    return `<ol class="lista-combates">${lista.map(c => {
      const g = c.gana === 'b' ? c.b : c.a, p = c.gana === 'b' ? c.a : c.b;
      const lado = yo && String(c.b.u || '').toLowerCase() === yo && String(c.a.u || '').toLowerCase() !== yo ? 'b' : 'a';
      const res = c.gana === lado ? 'gano' : 'pierdo';
      // Cómo terminó cada uno: transformado (Mega, Dominante) o en su forma normal (también el Gigamax que volvió)
      const ult = (c.t || []).length - 1, fm = x => formaEn(c, x, ult);
      const nom = x => conFormas(c) ? (fm(x) && c[x].f ? c[x].f : c[x].n) : nombreDe(c[x]);
      const mini = x => `<span class="mini-l${c.gana === x ? '' : ' derrota'}">${sprite(pokeForma(c[x], fm(x)), 'mini')}</span>`;
      return `<li class="${res}"><a href="?c=${c.id}" data-c="${c.id}" title="${res === 'gano' ? 'Victoria' : 'Derrota'} de @${esc(c[lado].u)}">
        <span class="num">#${c.id}</span>
        <span class="lados">${mini('a')}<b>${esc(nom('a'))}</b> <small>@${esc(c.a.u)}</small>
          <span class="vs">vs</span>${mini('b')}<b>${esc(nom('b'))}</b> <small>@${esc(c.b.u)}</small></span>
        <span class="res">🏆 @${esc(g.u)}</span><span class="cuando">${esc(fecha(c.fecha))}</span></a></li>`;
    }).join('')}</ol>`;
  }
  function listaCombates() {
    document.title = 'Combates · Mask Pokédex';
    app.innerHTML = `<section class="portada combates">
      <h1>Combates Pokémon</h1>
      <p>${combates.length ? 'Los últimos combates del directo. Toca uno para verlo turno a turno.' : 'Aún no hay combates. ¡Canjea «Combate Pokemon» en el directo y escribe el usuario de tu rival!'}</p>
      ${combates.length ? filasCombates(combates, recordado()) : ''}
    </section>`;
    enlacesInternos(app);
  }
  function verCombate(id, intentos) {
    const c = combates.find(x => Number(x.id) === id);
    if (!c) {
      // Recién terminado: se sube en un par de segundos, pero la web (GitHub Pages) tarda un minuto en publicarlo.
      // Mientras, se lee directamente del repositorio cada 3 s (al momento); si eso falla, se espera a la web cada 10 s.
      intentos = intentos || 0;
      document.title = 'Combate #' + id + ' · Mask Pokédex';
      const max = 60;
      app.innerHTML = intentos < max
        ? `<p class="aviso">⚔️ El combate #${esc(id)} se está subiendo…<br>Esta página se abrirá sola en cuanto esté (unos segundos).</p>`
        : `<p class="aviso">No encuentro el combate #${esc(id)}. <a href="?combates" data-combates>Ver todos los combates</a></p>`;
      enlacesInternos(app);
      if (intentos < max) esperaCombate = setTimeout(async () => {
        if (!(intentos < 40 && await combatesDelRepo())) await cargarCombates();
        verCombate(id, intentos + 1);
      }, intentos < 40 && repoWeb() ? 3000 : 10000);
      return;
    }
    document.title = `${c.a.n} vs ${c.b.n} · Combate #${c.id} · Mask Pokédex`;
    const t = c.t || [], ult = t.length ? t[t.length - 1] : null;
    const hpA = ult ? ult[2] : c.a.max, hpB = ult ? ult[3] : c.b.max;
    const gana = c.gana === 'b' ? c.b : c.a, pierde = c.gana === 'b' ? c.a : c.b;
    c.a._formas = c.b._formas = conFormas(c);
    const fin_ = t.length - 1, fA = formaEn(c, 'a', fin_), fB = formaEn(c, 'b', fin_);
    const luchador = (l, x, hp, fm) => `<div class="luchador ${c.gana === x ? 'ganador' : 'perdedor'}" data-x="${x}" data-forma="${fm}">
      <div class="spr">${spriteAnim(pokeForma(l, fm))}</div>
      <div class="quien"><b class="nombre">${esc(nombreForma(l, fm))}</b> <span class="nv">Nv. ${l.nv}</span></div>
      <div class="entrenador-de">${enlaceE(l.u)}${l.e ? ` · <small>${esc(l.e)}</small>` : ''}</div>
      <div class="vida">${barra(hp, l.max)}<span class="ps"><span class="hp">${hp}</span> / ${l.max} PS</span></div>
      ${c.gana === x ? '<div class="corona">🏆 Ganador</div>' : ''}
    </div>`;
    app.innerHTML = `<section class="combate">
      <p class="volver"><a href="?combates" data-combates>← Todos los combates</a></p>
      <h1>Combate #${c.id}</h1>
      <p class="resumen">${esc(fecha(c.fecha))} · ${t.length} ataques</p>
      <div class="fijo-combate">
      <div class="ring">${luchador(c.a, 'a', hpA, fA)}<div class="vs">VS</div>${luchador(c.b, 'b', hpB, fB)}</div>
      <div class="resultado">
        <p class="gana">🏆 Gana <b>${esc(nombreForma(gana, c.gana === 'b' ? fB : fA))}</b> de ${enlaceE(gana.u)} contra ${esc(nombreForma(pierde, c.gana === 'b' ? fA : fB))} de ${enlaceE(pierde.u)}${c.motivo === 'tiempo' ? ' <small>(el combate se alargó demasiado: gana quien conservaba más vida)</small>' : ''}</p>
        ${c.premio ? `<p class="premio">🎁 ${esc(c.premio)}${c.sube ? ` ¡Sube al nivel ${c.nivel}!` : ''}</p>` : ''}
        ${c.gana === 'a' ? `<p class="nota">@${esc(c.a.u)} recupera sus puntos del canal.</p>` : ''}
      </div>
      <div class="controles"><button id="repetir" type="button">▶ Ver paso a paso</button></div>
      </div>
      <div class="caja-turnos" id="cajaTurnos">
        <h2>⚔️ Turno a turno <small>(${t.length} ataques)</small></h2>
        <ol class="turnos"><li class="turno inicio"><span class="n">0</span><span class="txt">⚔️ ¡Empieza el combate! ${esc(nombreForma(c.a, formaEn(c, 'a', -1)))} de @${esc(c.a.u)} contra ${esc(nombreForma(c.b, formaEn(c, 'b', -1)))} de @${esc(c.b.u)}</span>
          <span class="ps">${esc(c.a.n)} ${c.a.max} · ${esc(c.b.n)} ${c.b.max}</span></li>${t.map((x, i) => `<li class="turno ${x[1] === 'b' ? 'b' : 'a'}" data-i="${i}">
          <span class="n">${i + 1}</span><span class="txt">${esc(x[0])}</span>
          <span class="ps">${esc(c.a.n)} ${x[2]} · ${esc(c.b.n)} ${x[3]}</span></li>`).join('')}</ol>
      </div>
    </section>`;
    enlacesInternos(app);
    altoCabecera(); altoCaja(); app.querySelectorAll('.luchador img').forEach(im => im.addEventListener('load', altoCaja));
    // El botón empieza o para la repetición
    const fin = () => { pararRepeticion(); app.querySelector('.combate').classList.remove('repitiendo'); pintarVida(c, hpA, hpB); pintarForma(c, t.length - 1); document.getElementById('repetir').textContent = '▶ Ver paso a paso'; };
    finRepeticion = fin;
    document.getElementById('repetir').addEventListener('click', () => {
      if (repeticion) { fin(); return; }
      document.getElementById('repetir').textContent = '⏹ Parar';
      repetir(c);
    });
  }
  // Cambia la animación (y el nombre) del que se transforma o vuelve a su forma normal en el turno i
  function pintarForma(c, i) {
    for (const x of ['a', 'b']) {
      const el = app.querySelector(`.luchador[data-x="${x}"]`), f = formaEn(c, x, i); if (!el || String(el.dataset.forma) === String(f)) continue;
      el.dataset.forma = f;
      // El Pokémon se encoge hasta 0 y la nueva forma crece desde 0 hasta su tamaño (unos 0,4 s en total)
      const spr = el.querySelector('.spr'), html = spriteAnim(pokeForma(c[x], f)), nom = nombreForma(c[x], f);
      clearTimeout(el._cambio); spr.classList.add('encoger');
      el._cambio = setTimeout(() => { spr.innerHTML = html; el.querySelector('.nombre').textContent = nom; spr.classList.remove('encoger'); }, 180);
    }
  }
  // El recuadro de los turnos ocupa lo que queda de pantalla: la página no se mueve y, si hay más turnos, sale su barra
  function altoCaja() {
    const ol = document.querySelector('.caja-turnos .turnos'); if (!ol) return;
    const pie = document.querySelector('.pie'), arriba = ol.getBoundingClientRect().top + window.scrollY;
    const libre = window.innerHeight - arriba - (pie ? pie.offsetHeight + 24 : 24) - 18;
    ol.style.maxHeight = Math.max(140, Math.floor(libre)) + 'px';
  }
  window.addEventListener('resize', () => altoCaja());
  let finRepeticion = () => { };
  function pintarVida(c, hpA, hpB) {
    for (const [x, hp, max] of [['a', hpA, c.a.max], ['b', hpB, c.b.max]]) {
      const el = app.querySelector(`.luchador[data-x="${x}"]`); if (!el) continue;
      el.querySelector('.barra-vida i').style.width = (max > 0 ? Math.max(0, 100 * hp / max) : 0).toFixed(1) + '%';
      el.querySelector('.hp').textContent = hp;
    }
  }
  function pararRepeticion() { clearTimeout(repeticion); repeticion = 0; }
  // Los luchadores se quedan fijos justo debajo de la cabecera (que también es fija)
  function altoCabecera() {
    const cab = document.querySelector('.cabecera'), fijo = document.querySelector('.fijo-combate'), raiz = document.documentElement.style;
    if (cab) raiz.setProperty('--alto-cab', cab.offsetHeight + 'px');
    if (fijo) raiz.setProperty('--alto-fijo', fijo.offsetHeight + 'px');
  }
  window.addEventListener('resize', altoCabecera);
  function repetir(c) {
    pararRepeticion();
    const filas = [...app.querySelectorAll('.turnos .turno:not(.inicio)')], t = c.t || [], inicio = app.querySelector('.turnos .turno.inicio');
    app.querySelector('.combate').classList.add('repitiendo');
    filas.forEach(f => f.classList.remove('visto', 'actual'));
    if (inicio) inicio.classList.add('visto', 'actual');
    app.querySelectorAll('.luchador').forEach(el => el.classList.remove('ko'));
    pintarVida(c, c.a.max, c.b.max);
    pintarForma(c, -1);
    const caja = app.querySelector('.caja-turnos .turnos'); if (caja) caja.scrollTop = 0;
    let i = 0;
    const paso = () => {
      if (i > 0) filas[i - 1].classList.remove('actual'); else if (inicio) inicio.classList.remove('actual');
      if (i >= t.length) { finRepeticion(); return; }
      filas[i].classList.add('visto', 'actual');
      filas[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      pintarVida(c, t[i][2], t[i][3]);
      pintarForma(c, i);
      app.querySelectorAll('.luchador').forEach(el => el.classList.toggle('ko', Number(el.dataset.x === 'b' ? t[i][3] : t[i][2]) <= 0));
      i++; repeticion = setTimeout(paso, 600);
    };
    // Paso previo: los dos Pokémon con toda su vida antes del primer ataque
    repeticion = setTimeout(paso, 1200);
  }

  // login = entrenador; sin login (Pokédex general) "veces" dice cuántos entrenadores tienen cada uno
  function pintar(login, cap, veces) {

    const t = estado.tab, cel = CAT.celda, cols = CAT.columnas;
    if (!login && veces) {
      const q0 = estado.texto.trim().toLowerCase();
      const html0 = TABS[t].filter(p => {
        const tiene = cap[t].has(p.clave);
        if (estado.filtro === 'tiene' && !tiene) return false;
        if (estado.filtro === 'falta' && tiene) return false;
        return !q0 || p.nombre.toLowerCase().includes(q0) || String(p.dex) === q0.replace(/^#/, '');
      }).map(p => {
        const n = veces[t].get(String(p.clave)) || 0;
        return `<div class="poke ${n ? 'tiene' : 'falta'}" data-anim="${esc(p.anim || '')}" title="${esc(p.nombre)} · ${n ? 'lo tiene' + (n === 1 ? ' 1 entrenador' : 'n ' + n + ' entrenadores') : 'nadie lo tiene todavía'}">
          ${n ? `<span class="nivel veces">×${n}</span>` : ''}
          <div class="img" style="background-image:url(img/${p.hoja}.jpg);background-position:-${(p.idx % cols) * cel}px -${Math.floor(p.idx / cols) * cel}px"></div>
          <div class="n">#${String(p.dex).padStart(4, '0')}</div><div class="nom">${esc(p.nombre)}</div></div>`;
      }).join('');
      document.getElementById('rejilla').innerHTML = html0 || '<p class="aviso">Nada que mostrar con este filtro.</p>';
      return;
    }
    const ent = datos.e[login] || {}, niveles = ent.nv || {};
    const vistos = capturasVistas(login, cap);
    const q = estado.texto.trim().toLowerCase();
    const lista = TABS[t].filter(p => {
      const tiene = cap[t].has(p.clave);
      if (estado.filtro === 'tiene' && !tiene) return false;
      if (estado.filtro === 'falta' && tiene) return false;
      if (estado.medalla) {
        const m = tiene ? medalla(niveles[t === 'shiny' ? 's_' + p.clave : String(p.clave)] || 0) : null;
        if (!m || (estado.medalla !== 'con' && m[2] !== estado.medalla)) return false;
      }
      return !q || p.nombre.toLowerCase().includes(q) || String(p.dex) === q.replace(/^#/, '');
    });
    const html = lista.map(p => {
      const tiene = cap[t].has(p.clave);
      const pos = `-${(p.idx % cols) * cel}px -${Math.floor(p.idx / cols) * cel}px`;
      // En la pestaña Shiny, el nivel es el del shiny (s_<clave>), que sube aparte del normal
      const idNv = t === 'shiny' ? 's_' + p.clave : String(p.clave);
      const nv = tiene ? niveles[idNv] : 0, esAcomp = tiene && ent.a !== undefined && String(ent.ai || ent.a) === idNv;
      const nuevo = tiene && !esAcomp && !vistos.has(t + ':' + p.clave);
      return `<div class="poke ${tiene ? 'tiene' : 'falta'}${nuevo ? ' nuevo' : ''}${claseMedalla(nv)}${esAcomp ? ' acompanante' : ''}" data-k="${esc(t + ':' + p.clave)}" data-anim="${esc(p.anim || '')}" title="${esc(p.nombre)}${tiene ? ' · capturado' : ' · no capturado'}${nv ? ' · nivel ' + nv : ''}${medalla(nv) ? ' · medalla de ' + medalla(nv)[2] : ''}${esAcomp ? ' · acompañante' : ''}">
        ${esAcomp ? '<span class="marca acomp">★</span>' : nuevo ? '<span class="marca ok" title="¡Nuevo!">●</span>' : ''}${nv ? `<span class="nivel">${medalla(nv) ? medalla(nv)[1] + ' ' : ''}Nv. ${nv}</span>` : ''}
        <div class="img" style="background-image:url(img/${p.hoja}.jpg);background-position:${pos}"></div>
        <div class="n">#${String(p.dex).padStart(4, '0')}</div><div class="nom">${esc(p.nombre)}</div></div>`;
    }).join('');
    // Al pasar el ratón (o tocar) por una captura nueva, se quita el punto verde y queda como vista
    document.getElementById('rejilla').innerHTML = html || `<p class="aviso">${estado.medalla ? 'Todavía no tienes ningún Pokémon con esa medalla en esta pestaña. ¡Sube a tu acompañante de nivel hablando en el chat!' : 'Nada que mostrar con este filtro.'}</p>`;
    document.querySelectorAll('#rejilla .poke.nuevo').forEach(el => {
      const visto = () => {
        if (!el.classList.contains('nuevo')) return;
        el.classList.remove('nuevo'); const m = el.querySelector('.marca.ok'); if (m) m.remove();
        vistos.add(el.dataset.k); guardarVistas(login, vistos);
      };
      el.addEventListener('pointerenter', visto); el.addEventListener('click', visto);
    });
  }
  // Capturas ya vistas de cada entrenador (en este navegador). La primera vez se dan todas por vistas: el punto verde
  // solo sale en las que lleguen después.
  function capturasVistas(login, cap) {
    let lista = null; try { lista = JSON.parse(localStorage.getItem('pkx_vistos_' + login)); } catch (e) { }
    if (Array.isArray(lista)) return new Set(lista);
    const s = new Set(); for (const t of tabs) for (const c of cap[t]) s.add(t + ':' + c);
    guardarVistas(login, s); return s;
  }
  function guardarVistas(login, s) { try { localStorage.setItem('pkx_vistos_' + login, JSON.stringify([...s])); } catch (e) { } }

  // ---- Animación: al pasar el ratón (o al tocar en el móvil) se cambia la miniatura por la animación ----
  const rejillaDe = () => document.getElementById('rejilla');
  let actual = null, espera = 0, tipoPuntero = 'mouse';
  function animar(el) {
    if (actual === el) return;
    parar();
    const ruta = el.dataset.anim; if (!ruta) return;
    actual = el;
    const img = new Image(); img.className = 'anim'; img.alt = '';
    img.onload = () => { if (actual === el) el.classList.add('animando'); };
    img.src = 'anim/' + ruta.split('/').map(encodeURIComponent).join('/') + '.gif';
    el.querySelector('.img').appendChild(img);
  }
  function parar() {
    clearTimeout(espera);
    if (!actual) return;
    actual.classList.remove('animando');
    const img = actual.querySelector('img.anim'); if (img) img.remove();
    actual = null;
  }
  document.addEventListener('pointerdown', ev => { tipoPuntero = ev.pointerType || 'mouse'; }, true);
  document.addEventListener('pointerover', ev => {
    if (ev.pointerType && ev.pointerType !== 'mouse') return;
    const el = ev.target.closest && ev.target.closest('.poke'); if (!el || !rejillaDe() || !rejillaDe().contains(el)) return;
    clearTimeout(espera); espera = setTimeout(() => animar(el), 120);   // un poco de espera: al cruzar la rejilla no se cargan todas
  });
  document.addEventListener('pointerout', ev => {
    if (ev.pointerType && ev.pointerType !== 'mouse') return;
    const el = ev.target.closest && ev.target.closest('.poke'); if (!el) return;
    if (ev.relatedTarget && el.contains(ev.relatedTarget)) return;
    clearTimeout(espera); if (actual === el) parar();
  });
  document.addEventListener('click', ev => {
    if (tipoPuntero === 'mouse') return;
    const el = ev.target.closest && ev.target.closest('.poke');
    if (!el) { parar(); return; }
    if (actual === el) parar(); else animar(el);
  });

  document.getElementById('buscarEntrenador').addEventListener('submit', ev => { ev.preventDefault(); buscar(); });
  function buscar() {
    const v = entrada.value.trim().replace(/^@/, '');
    if (!v) return;
    const k = Object.keys(datos.e).find(x => x === v.toLowerCase() || (datos.e[x].n || '').toLowerCase() === v.toLowerCase()) || v.toLowerCase();
    if (datos.e[k]) recordar(k);
    estado.tab = 'normal'; ir(k);
  }

  cargarCapturas();
})();
