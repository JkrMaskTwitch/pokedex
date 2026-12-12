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

  let datos = null, estado = { tab: 'normal', filtro: 'todos', texto: '' };

  function cargarCapturas() {
    const s = document.createElement('script');
    s.src = 'capturas.js?t=' + Date.now();   // evitar la caché: los datos cambian a menudo
    s.onload = () => { datos = window.CAPTURAS || { e: {} }; iniciar(); };
    s.onerror = () => { datos = { e: {} }; iniciar(); };
    document.body.appendChild(s);
  }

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
    ruta();
  }

  function ruta() {
    const p = new URLSearchParams(location.search);
    const e = (p.get('e') || '').trim().replace(/^@/, '');
    const t = p.get('d');
    if (t && tabs.includes(t)) estado.tab = t;
    if (e) { entrada.value = e; verEntrenador(e.toLowerCase()); } else { entrada.value = ''; portada(); }
  }
  function ir(login, tab) {
    const u = new URL(location.href);
    u.search = login ? '?e=' + encodeURIComponent(login) + (tab && tab !== 'normal' ? '&d=' + tab : '') : '';
    history.pushState(null, '', u); ruta();
  }

  function portada() {
    document.title = 'Mask Pokédex';
    const filas = Object.keys(datos.e).map(k => ({ k, n: datos.e[k].n || k, ...contar(k) }))
      .filter(r => r.total + r.shiny > 0).sort((a, b) => b.total - a.total || b.shiny - a.shiny || a.n.localeCompare(b.n));
    app.innerHTML = `<section class="portada">
      <h1>Entrenadores</h1>
      <p>${filas.length ? 'Busca tu nombre de Twitch o elige uno de la lista para ver su Pokédex.' : 'Aún no hay capturas registradas.'}</p>
      <ol class="ranking">${filas.map((r, i) => `<li><a href="?e=${encodeURIComponent(r.k)}" data-e="${esc(r.k)}">
        <span class="pos">${i + 1}</span><span>${esc(r.n)}</span>
        <span class="num">${r.total}${r.shiny ? `<small>✨ ${r.shiny}</small>` : ''}</span></a></li>`).join('')}</ol>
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
    // Acompañante (lo elige con !acompañante en el chat) y su nivel
    let acomp = '';
    if (e.a) {
      let p = null; for (const t of tabs) { p = TABS[t].find(x => String(x.clave) === String(e.a)); if (p) break; }
      const nv = e.nv && e.nv[e.a];
      if (p) acomp = `<p class="acomp">★ Acompañante: <b>${esc(p.nombre)}</b>${nv ? ` · nivel ${nv}` : ''}</p>`;
    }
    app.innerHTML = `<section class="entrenador">
      <h1>${esc(nombre)}</h1>
      <p class="resumen">${tot.total} Pokémon capturados${tot.shiny ? ` · ${tot.shiny} shiny ✨` : ''}</p>${acomp}
      <div class="pestanas" role="tablist">${tabs.map(t => {
        const n = TABS[t].filter(p => cap[t].has(p.clave)).length, de = TABS[t].length;
        return `<button class="pestana ${t === 'shiny' ? 'shiny' : ''}" role="tab" data-t="${t}" aria-selected="${t === estado.tab}">
          ${NOMBRES[t]}<span class="cuenta">${n} / ${de}</span><span class="barra"><i style="width:${(100 * n / de).toFixed(1)}%"></i></span></button>`;
      }).join('')}</div>
      <div class="filtros">
        <button class="chip" data-f="todos">Todos</button><button class="chip" data-f="tiene">Capturados</button><button class="chip" data-f="falta">Me faltan</button>
        <input id="filtroTexto" type="search" placeholder="Buscar por nombre o número" value="${esc(estado.texto)}">
      </div>
      <div class="rejilla" id="rejilla"></div>
    </section>`;
    app.querySelectorAll('.pestana').forEach(b => b.addEventListener('click', () => { estado.tab = b.dataset.t; ir(login, estado.tab); }));
    app.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => { estado.filtro = b.dataset.f; pintar(login, cap); }));
    document.getElementById('filtroTexto').addEventListener('input', ev => { estado.texto = ev.target.value; pintar(login, cap); });
    pintar(login, cap);
  }

  function pintar(login, cap) {
    app.querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === estado.filtro));
    const t = estado.tab, cel = CAT.celda, cols = CAT.columnas;
    const ent = datos.e[login] || {}, niveles = ent.nv || {};
    const q = estado.texto.trim().toLowerCase();
    const lista = TABS[t].filter(p => {
      const tiene = cap[t].has(p.clave);
      if (estado.filtro === 'tiene' && !tiene) return false;
      if (estado.filtro === 'falta' && tiene) return false;
      return !q || p.nombre.toLowerCase().includes(q) || String(p.dex) === q.replace(/^#/, '');
    });
    const html = lista.map(p => {
      const tiene = cap[t].has(p.clave);
      const pos = `-${(p.idx % cols) * cel}px -${Math.floor(p.idx / cols) * cel}px`;
      const nv = tiene ? niveles[p.clave] : 0, esAcomp = tiene && ent.a !== undefined && String(ent.a) === String(p.clave);
      return `<div class="poke ${tiene ? 'tiene' : 'falta'}${esAcomp ? ' acompanante' : ''}" data-anim="${esc(p.anim || '')}" title="${esc(p.nombre)}${tiene ? ' · capturado' : ' · no capturado'}${nv ? ' · nivel ' + nv : ''}${esAcomp ? ' · acompañante' : ''}">
        ${tiene ? (esAcomp ? '<span class="marca acomp">★</span>' : '<span class="marca ok">●</span>') : ''}${nv ? `<span class="nivel">Nv. ${nv}</span>` : ''}
        <div class="img" style="background-image:url(img/${p.hoja}.jpg);background-position:${pos}"></div>
        <div class="n">#${String(p.dex).padStart(4, '0')}</div><div class="nom">${esc(p.nombre)}</div></div>`;
    }).join('');
    document.getElementById('rejilla').innerHTML = html || '<p class="aviso">Nada que mostrar con este filtro.</p>';
  }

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

  document.getElementById('buscarEntrenador').addEventListener('submit', ev => {
    ev.preventDefault();
    const v = entrada.value.trim().replace(/^@/, '');
    if (!v) return;
    const k = Object.keys(datos.e).find(x => x === v.toLowerCase() || (datos.e[x].n || '').toLowerCase() === v.toLowerCase()) || v.toLowerCase();
    estado.tab = 'normal'; ir(k);
  });

  cargarCapturas();
})();
