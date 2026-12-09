// Comportements du site, sans dépendance. Tout est gardé sur l'appareil (localStorage) :
// - les relevés de la cuisine (arbre des possibilités), transmis à la brigade par le lien
//   « index.html?fours=2&etuve=chaud&… » ;
// - le rôle choisi, l'étape en cours et les étapes faites de chaque feuille de route ;
// - les cases cochées, les champs libres et les relevés de sonde.
// « ?h=10:30 » dans l'adresse simule une heure du samedi (répétition), le temps de l'onglet.
(function () {
  'use strict';
  var store, session;
  try { store = window.localStorage; } catch (err) { store = null; }
  try { session = window.sessionStorage; } catch (err) { session = null; }
  document.documentElement.classList.add('js');

  var CLE_CUISINE = 'bourguignon:cuisine';
  var CLE_HEURE = 'bourguignon:heure-simulee';
  var modele = JSON.parse(document.getElementById('questions').textContent);
  var page = location.pathname.split('/').pop() || 'index.html';

  function lireJson(cle) {
    try { return store ? JSON.parse(store.getItem(cle)) : null; } catch (err) { return null; }
  }
  function ecrireJson(cle, v) {
    if (!store) return;
    try { store.setItem(cle, JSON.stringify(v)); } catch (err) { /* stockage plein ou refusé */ }
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hFr(m) { var h = Math.floor(m / 60), mm = m % 60; return h + ' h' + (mm ? ' ' + pad(mm) : ''); }
  function hIso(m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
  function minutesDe(s) {
    var r = /^(\d{1,2}):(\d{2})$/.exec(s || '');
    return r ? Number(r[1]) * 60 + Number(r[2]) : null;
  }

  // ------------------------------------------------------------ relevés de la cuisine

  var valides = {};
  modele.questions.forEach(function (q) {
    valides[q.cle] = q.reponses.map(function (r) { return r.v; });
  });

  var params = new URLSearchParams(location.search);
  var recues = {};
  Object.keys(valides).forEach(function (k) {
    var v = params.get(k);
    if (v !== null && valides[k].indexOf(v) >= 0) recues[k] = v;
  });
  if (Object.keys(recues).length) {
    var base = lireJson(CLE_CUISINE) || { reponses: {} };
    Object.keys(recues).forEach(function (k) { base.reponses[k] = recues[k]; });
    base.releve = true;
    ecrireJson(CLE_CUISINE, base);
  }
  if (params.has('h') && session) {
    if (minutesDe(params.get('h')) !== null) session.setItem(CLE_HEURE, params.get('h'));
    else session.removeItem(CLE_HEURE);
  }
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);

  function releve() { var c = lireJson(CLE_CUISINE); return !!(c && c.releve); }

  function reponses() {
    var cfg = lireJson(CLE_CUISINE);
    var r = {};
    Object.keys(modele.defaut).forEach(function (k) { r[k] = modele.defaut[k]; });
    if (cfg && cfg.reponses) Object.keys(cfg.reponses).forEach(function (k) {
      if (valides[k] && valides[k].indexOf(cfg.reponses[k]) >= 0) r[k] = cfg.reponses[k];
    });
    return r;
  }

  function correspond(si, r) {
    return (si || '').split(/\s+/).filter(Boolean).every(function (tok) {
      var i = tok.indexOf('=');
      return tok.slice(i + 1).split('|').indexOf(r[tok.slice(0, i)]) >= 0;
    });
  }

  function libelle(cle, v, champ) {
    var q = modele.questions.filter(function (x) { return x.cle === cle; })[0];
    var rep = q && q.reponses.filter(function (x) { return x.v === v; })[0];
    return rep ? rep[champ] : '';
  }

  function resume(r) {
    var morceaux = [];
    Object.keys(r).forEach(function (k) {
      var c = libelle(k, r[k], 'court');
      if (c) morceaux.push(c);
    });
    return morceaux.join(', ');
  }

  function appliquer() {
    var r = reponses();
    var ok = releve();
    document.querySelectorAll('[data-si]').forEach(function (el) {
      el.hidden = !correspond(el.getAttribute('data-si'), r);
    });
    document.querySelectorAll('.t-col').forEach(function (el) {
      el.textContent = r.alarme === 'oui' ? '230 °C' : '250 °C';
    });
    document.querySelectorAll('tr[data-q]').forEach(function (tr) {
      tr.classList.toggle('choisi', r[tr.dataset.q] === tr.dataset.v);
    });
    document.querySelectorAll('[data-releve]').forEach(function (el) {
      el.hidden = (el.dataset.releve === 'oui') !== ok;
    });
    document.querySelectorAll('[data-resume-cuisine]').forEach(function (el) {
      el.textContent = resume(r);
    });
    var etat = document.getElementById('etat-cuisine');
    if (etat) {
      etat.innerHTML = esc((ok ? 'Cuisine relevée : ' : 'Cuisine pas encore relevée, plan supposé : ') + resume(r) + '. ')
        + '<a href="vendredi.html#releves">' + (ok ? 'Modifier' : 'Saisir les relevés') + '</a>';
    }
    document.querySelectorAll('[data-etat-releves]').forEach(function (el) {
      el.textContent = ok
        ? 'Enregistré sur ce téléphone : ' + resume(r) + '. Le plan, la recette et les fiches suivent. Envoie le lien à la brigade.'
        : 'Rien n\'est encore relevé : le site suit le plan par défaut (' + resume(r) + ').';
    });
  }

  var form = document.getElementById('form-releves');
  if (form) {
    var r0 = reponses();
    form.querySelectorAll('input[type=radio]').forEach(function (input) {
      input.checked = r0[input.name] === input.value;
      input.addEventListener('change', function () {
        var cfg = lireJson(CLE_CUISINE) || { reponses: {} };
        cfg.reponses = cfg.reponses || {};
        // Une première réponse enregistre aussi les autres valeurs affichées.
        form.querySelectorAll('input[type=radio]:checked').forEach(function (c) { cfg.reponses[c.name] = c.value; });
        cfg.releve = true;
        ecrireJson(CLE_CUISINE, cfg);
        appliquer();
        if (feuille) majFeuille();
      });
    });
    var bouton = document.querySelector('[data-action=copier-lien]');
    var sortie = document.querySelector('.lien-brigade');
    if (bouton) bouton.addEventListener('click', function () {
      var r = reponses();
      var q = Object.keys(r).map(function (k) { return k + '=' + encodeURIComponent(r[k]); }).join('&');
      var url = location.href.replace(/[^/]*([?#].*)?$/, '') + 'index.html?' + q;
      sortie.textContent = url;
      sortie.hidden = false;
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () {
        bouton.textContent = 'Lien copié';
      }, function () { /* copie refusée : le lien reste affiché */ });
    });
    var reset = document.querySelector('[data-action=effacer-releves]');
    if (reset) reset.addEventListener('click', function () {
      if (store) store.removeItem(CLE_CUISINE);
      var r = reponses();
      form.querySelectorAll('input[type=radio]').forEach(function (input) {
        input.checked = r[input.name] === input.value;
      });
      appliquer();
      if (feuille) majFeuille();
    });
  }

  appliquer();

  // ------------------------------------------------------------ heure

  function heureSimulee() { return session ? minutesDe(session.getItem(CLE_HEURE)) : null; }

  // L'heure du samedi : simulée, ou réelle le jour J. null sinon.
  function maintenant() {
    var s = heureSimulee();
    if (s !== null) return { m: s, simulee: true };
    var d = new Date();
    var iso = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    if (iso === modele.jour) return { m: d.getHours() * 60 + d.getMinutes(), simulee: false };
    return null;
  }

  // ------------------------------------------------------------ feuille de route (pages par rôle)

  var feuille = document.querySelector('.feuille');
  var majFeuille = function () {};

  if (feuille) (function () {
    var poste = feuille.dataset.poste;
    var CLE_FAIT = 'bourguignon:fait:' + poste;
    var CLE_COURANT = 'bourguignon:courant:' + poste;
    ecrireJson('bourguignon:role', { poste: poste, page: page });

    var vues = [].slice.call(feuille.querySelectorAll('.vue'));
    var onglets = [].slice.call(feuille.querySelectorAll('.onglets a'));
    var barre = feuille.querySelector('.barre');
    var bPrec = barre.querySelector('[data-action=prec]');
    var bFait = barre.querySelector('[data-action=fait]');
    var compteur = barre.querySelector('.compteur');
    var noteHeure = document.getElementById('maintenant');
    var courant = null;
    var vueActive = null;

    function faits() { return lireJson(CLE_FAIT) || {}; }
    function etapes() {
      return [].slice.call(feuille.querySelectorAll('.etape')).filter(function (s) { return !s.hidden; });
    }
    function numerotees() { return etapes().filter(function (s) { return s.id !== 'e-fin'; }); }

    function etapeALHeure() {
      var n = maintenant();
      if (!n) return null;
      var enCours = numerotees().filter(function (s) {
        return s.dataset.debut && Number(s.dataset.debut) <= n.m && n.m < Number(s.dataset.fin);
      });
      return enCours.length ? enCours[enCours.length - 1] : null;
    }

    function premiereAFaire() {
      var f = faits();
      var a = etapeALHeure();
      var p = etapes()[0];
      // « Dès ton arrivée » (renfort) passe avant l'étape à l'heure.
      if (p && p.dataset.jour === 'Samedi' && !p.dataset.debut && !f[p.dataset.id]) return p;
      if (a && !f[a.dataset.id]) return a;
      return etapes().filter(function (s) { return !f[s.dataset.id]; })[0] || etapes()[0];
    }

    function montrer(vue, etape) {
      vueActive = vue;
      vues.forEach(function (v) { v.classList.toggle('active', v.dataset.vue === vue); });
      onglets.forEach(function (a) {
        if (a.dataset.vue === vue) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      courant = vue === 'etapes' ? etape : courant;
      etapes().forEach(function (s) { s.classList.toggle('active', s === courant); });
      if (vue === 'etapes' && courant) ecrireJson(CLE_COURANT, courant.id);
      majFeuille();
    }

    function route(defiler) {
      var h = decodeURIComponent(location.hash.slice(1));
      var cible = h ? document.getElementById(h) : null;
      if (cible && !feuille.contains(cible)) cible = null;
      var saved = document.getElementById(lireJson(CLE_COURANT) || '');
      if (!(saved && !saved.hidden && saved.classList.contains('etape'))) saved = null;
      if (cible && cible.classList.contains('etape')) {
        if (cible.hidden) {
          // Étape d'une autre variante du plan : la même étape dans la variante active.
          cible = etapes().filter(function (s) { return s.dataset.id === cible.dataset.id; })[0] || saved || premiereAFaire();
        }
        montrer('etapes', cible);
      } else if (cible && cible.classList.contains('vue')) {
        montrer(cible.dataset.vue, saved || premiereAFaire());
      } else if (cible && cible.closest('.vue')) {
        montrer(cible.closest('.vue').dataset.vue, saved || premiereAFaire());
        cible.scrollIntoView();
        return;
      } else {
        montrer(vues[0].dataset.vue, null);
        courant = saved || premiereAFaire();
        etapes().forEach(function (s) { s.classList.toggle('active', s === courant); });
        majFeuille();
      }
      if (defiler) {
        var tete = feuille.querySelector('.onglets');
        var y = tete.getBoundingClientRect().top + window.pageYOffset;
        if (window.pageYOffset > y) window.scrollTo(0, y);
      }
    }

    function aller(etape) {
      if (etape) location.hash = etape.id;
    }

    bPrec.addEventListener('click', function () {
      var liste = etapes();
      var i = liste.indexOf(courant);
      if (i > 0) aller(liste[i - 1]);
    });
    bFait.addEventListener('click', function () {
      if (!courant) return;
      var f = faits();
      if (!f[courant.dataset.id] && courant.id !== 'e-fin') {
        var n = new Date();
        f[courant.dataset.id] = hFr(n.getHours() * 60 + n.getMinutes());
        ecrireJson(CLE_FAIT, f);
      }
      var liste = etapes();
      var i = liste.indexOf(courant);
      var a = etapeALHeure();
      // Après « Dès ton arrivée », on rejoint directement l'étape à l'heure.
      if (!courant.dataset.debut && courant.dataset.jour === 'Samedi' && a && !f[a.dataset.id]) aller(a);
      else if (i < liste.length - 1) aller(liste[i + 1]); else majFeuille();
    });
    feuille.addEventListener('click', function (ev) {
      if (ev.target.closest('.note.maintenant [data-action=heure-reelle]')) {
        if (session) session.removeItem(CLE_HEURE);
        location.reload();
        return;
      }
      var b = ev.target.closest('[data-action=annuler-fait]');
      if (!b) return;
      var f = faits();
      delete f[b.dataset.id];
      ecrireJson(CLE_FAIT, f);
      majFeuille();
    });

    majFeuille = function () {
      var f = faits();
      var liste = numerotees();
      var a = etapeALHeure();
      // Étapes : marque « faite ».
      etapes().forEach(function (s) {
        var id = s.dataset.id;
        var p = s.querySelector('.etat-fait');
        s.classList.toggle('faite', !!f[id]);
        if (f[id]) {
          if (!p) {
            p = document.createElement('p');
            p.className = 'etat-fait';
            s.insertBefore(p, s.querySelector('h2').nextSibling);
          }
          p.innerHTML = 'Faite à ' + esc(f[id]) + '. <button type="button" class="lien" data-action="annuler-fait" data-id="'
            + esc(id) + '">Annuler</button>';
        } else if (p) {
          p.remove();
        }
      });
      // Barre du bas.
      barre.hidden = vueActive !== 'etapes';
      if (courant && courant.hidden) courant = premiereAFaire();
      if (courant) {
        var tout = etapes();
        var i = liste.indexOf(courant);
        compteur.textContent = i >= 0 ? (i + 1) + ' sur ' + liste.length : '';
        bPrec.disabled = tout.indexOf(courant) <= 0;
        var fin = courant.id === 'e-fin' || tout.indexOf(courant) === tout.length - 1;
        bFait.hidden = courant.id === 'e-fin';
        bFait.textContent = f[courant.dataset.id] ? (fin ? 'Faite' : 'Étape suivante') : 'C\'est fait';
        bFait.disabled = !!(f[courant.dataset.id] && fin);
      }
      // Ma journée.
      feuille.querySelectorAll('.journee li').forEach(function (li) {
        var lien = li.querySelector('a');
        var cible = lien.getAttribute('href').slice(1);
        var etat = li.querySelector('.etat');
        if (!etat) {
          etat = document.createElement('span');
          etat.className = 'etat';
          lien.appendChild(etat);
        }
        var id = li.dataset.id;
        li.classList.toggle('faite', !!f[id]);
        li.classList.toggle('courante', !!(courant && courant.id === cible));
        etat.textContent = f[id] ? 'faite à ' + f[id] : (a && a.id === cible ? 'à l\'heure' : '');
      });
      // Où en est-on par rapport à l'heure : toujours dit en simulation, sinon seulement en cas d'écart.
      var n = maintenant();
      if (noteHeure) {
        var texte = '', lien = '';
        if (n) {
          var debut = (n.simulee ? 'Heure simulée : ' : 'Il est ') + hFr(n.m) + '. ';
          var suivante = liste.filter(function (s) { return s.dataset.debut && Number(s.dataset.debut) > n.m; })[0];
          if (a && a !== courant) {
            texte = debut + 'À l\'heure, c\'est « ' + a.querySelector('h2').textContent + ' ». ';
            lien = '<a href="#' + a.id + '">Y aller</a>';
          } else if (a) {
            if (n.simulee) texte = debut + 'Tu es sur l\'étape prévue à cette heure. ';
          } else if (suivante) {
            texte = debut + 'Ta prochaine étape commence à ' + hFr(Number(suivante.dataset.debut)) + ', '
              + (Number(suivante.dataset.debut) - n.m < 60 ? 'dans ' + (Number(suivante.dataset.debut) - n.m) + ' min' : 'dans '
              + hFr(Number(suivante.dataset.debut) - n.m)) + ' : « ' + suivante.querySelector('h2').textContent + ' ». ';
            if (suivante !== courant) lien = '<a href="#' + suivante.id + '">La voir</a>';
          } else if (liste.some(function (s) { return s.dataset.debut; })) {
            texte = debut + 'Ta journée est finie. ';
          }
          if (texte && n.simulee) lien += (lien ? ' · ' : '') + '<button type="button" class="lien" data-action="heure-reelle">Revenir à l\'heure réelle</button>';
        }
        noteHeure.innerHTML = esc(texte) + lien;
        noteHeure.hidden = !texte;
      }
    };

    window.addEventListener('hashchange', function () { route(true); });
    route(false);
    setInterval(majFeuille, 60000);
  })();

  // ------------------------------------------------------------ vue « Maintenant » du chef

  var tableau = document.getElementById('tableau-maintenant');
  if (tableau) (function () {
    var deroule = JSON.parse(document.getElementById('deroule').textContent);
    var champ = document.getElementById('heure-sim');
    var bReelle = document.querySelector('.horloge [data-action=heure-reelle]');
    var noteSim = document.getElementById('note-sim');
    var REPETITION = 9 * 60;

    function lien(row, texte) {
      return row.lien ? '<a href="' + esc(row.lien) + '">' + esc(texte) + '</a>' : esc(texte);
    }
    function dans(m, t) {
      var d = t - m;
      return d < 60 ? 'dans ' + d + ' min' : 'dans ' + hFr(d);
    }

    function rendre() {
      var n = maintenant();
      var m = n ? n.m : REPETITION;
      if (document.activeElement !== champ) champ.value = hIso(m);
      bReelle.hidden = !(n && n.simulee);
      noteSim.textContent = n
        ? (n.simulee ? 'Heure simulée, pour répéter.' : 'Heure réelle.')
        : 'Avant samedi : choisis une heure pour répéter la journée.';
      var r = reponses();
      var rows = deroule.filter(function (x) { return correspond(x.si, r); });
      var enCours = rows.filter(function (x) { return x.debut <= m && m < x.fin; });
      var ensuite = rows.filter(function (x) { return x.debut > m && x.debut <= m + 60; });
      var aMoi = enCours.filter(function (x) { return x.chef; });
      var prochainMoi = rows.filter(function (x) { return x.chef && x.debut > m; })[0];
      var html = '<h3>À toi</h3>';
      if (aMoi.length) {
        html += '<ul class="a-toi">' + aMoi.map(function (x) {
          return '<li>' + lien(x, x.tache) + ' <span class="doux">jusqu\'à ' + hFr(x.fin) + '</span></li>';
        }).join('') + '</ul>';
      } else {
        html += '<p class="doux">Rien de prévu pour toi en ce moment : tour de la cuisine, contrôle des fours.</p>';
      }
      if (prochainMoi) {
        html += '<p>Ensuite : ' + lien(prochainMoi, prochainMoi.tache) + ' <span class="doux">à ' + hFr(prochainMoi.debut)
          + ', ' + dans(m, prochainMoi.debut) + '</span></p>';
      }
      html += '<h3>Dans la cuisine</h3>';
      var autres = enCours.filter(function (x) { return !x.chef; });
      html += autres.length
        ? '<table class="planning"><thead><tr><th>Qui</th><th>Quoi</th><th>Jusqu\'à</th></tr></thead><tbody>'
          + autres.map(function (x) {
            return '<tr><td>' + esc(x.qui) + '</td><td>' + lien(x, x.tache) + '</td><td class="h">' + hFr(x.fin) + '</td></tr>';
          }).join('') + '</tbody></table>'
        : '<p class="doux">Aucun poste en cours.</p>';
      html += '<h3>Dans l\'heure qui vient</h3>';
      html += ensuite.length
        ? '<table class="planning"><thead><tr><th>Heure</th><th>Quoi</th><th>Qui</th></tr></thead><tbody>'
          + ensuite.map(function (x) {
            return '<tr><td class="h">' + hFr(x.debut) + '</td><td>' + lien(x, x.tache) + '</td><td>' + esc(x.qui) + '</td></tr>';
          }).join('') + '</tbody></table>'
        : '<p class="doux">Rien ne commence dans l\'heure.</p>';
      tableau.innerHTML = html;
    }

    champ.addEventListener('change', function () {
      if (session && minutesDe(champ.value) !== null) session.setItem(CLE_HEURE, champ.value);
      rendre();
      majFeuille();
    });
    bReelle.addEventListener('click', function () {
      if (session) session.removeItem(CLE_HEURE);
      rendre();
      majFeuille();
    });
    if (form) form.addEventListener('change', rendre);
    rendre();
    setInterval(rendre, 60000);
  })();

  // ------------------------------------------------------------ relevés de sonde

  var formSonde = document.getElementById('sonde-form');
  if (formSonde) (function () {
    var CLE = 'bourguignon:sonde';
    var corps = document.querySelector('#sonde-table tbody');
    var quoi = formSonde.elements.quoi;
    function maintenantIso() { var d = new Date(); return hIso(d.getHours() * 60 + d.getMinutes()); }
    function seuil(nom) {
      var o = [].slice.call(quoi.options).filter(function (x) { return x.value === nom; })[0];
      return o ? { min: o.dataset.min, max: o.dataset.max } : {};
    }
    function rendre() {
      var liste = lireJson(CLE) || [];
      corps.innerHTML = liste.map(function (x, i) { return [x, i]; }).reverse().map(function (p) {
        var x = p[0], s = seuil(x.quoi), alerte = '';
        if (s.min && x.t < Number(s.min)) alerte = 'sous ' + s.min + ' °C';
        if (s.max && x.t > Number(s.max)) alerte = 'au-dessus de ' + s.max + ' °C';
        return '<tr' + (alerte ? ' class="alerte"' : '') + '><td class="h">' + esc(x.h.replace(':', ' h ')) + '</td><td>'
          + esc(x.quoi) + '</td><td class="q">' + esc(String(x.t).replace('.', ',')) + ' °C'
          + (alerte ? ' <strong>' + alerte + '</strong>' : '') + '</td><td class="ecran"><button type="button" '
          + 'class="lien" data-retirer="' + p[1] + '">Retirer</button></td></tr>';
      }).join('') || '<tr><td colspan="4" class="doux">Aucun relevé pour l\'instant.</td></tr>';
    }
    formSonde.elements.h.value = maintenantIso();
    formSonde.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var t = parseFloat(String(formSonde.elements.t.value).replace(',', '.'));
      if (isNaN(t)) { formSonde.elements.t.focus(); return; }
      var liste = lireJson(CLE) || [];
      liste.push({ h: formSonde.elements.h.value || maintenantIso(), quoi: quoi.value, t: t });
      ecrireJson(CLE, liste);
      formSonde.elements.t.value = '';
      formSonde.elements.h.value = maintenantIso();
      rendre();
    });
    corps.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-retirer]');
      if (!b) return;
      var liste = lireJson(CLE) || [];
      liste.splice(Number(b.dataset.retirer), 1);
      ecrireJson(CLE, liste);
      rendre();
    });
    rendre();
  })();

  // ------------------------------------------------------------ accueil

  var reprendre = document.getElementById('reprendre');
  if (reprendre) {
    var role = lireJson('bourguignon:role');
    var a = role && document.querySelector('.roles a[data-role="' + role.poste + '"]');
    if (a) {
      reprendre.innerHTML = 'Tu étais sur cette page : <a href="' + esc(a.getAttribute('href')) + '">'
        + esc(a.querySelector('.role').textContent) + '</a>.';
      reprendre.hidden = false;
    }
  }

  // ------------------------------------------------------------ cases à cocher et champs libres

  document.querySelectorAll('[data-cle]').forEach(function (el) {
    var cle = 'bourguignon:' + page + ':' + el.dataset.cle;
    if (store && store.getItem(cle) !== null) {
      if (el.type === 'checkbox') el.checked = store.getItem(cle) === '1';
      else el.value = store.getItem(cle);
    }
    el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', function () {
      if (store) store.setItem(cle, el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value);
    });
  });
})();
