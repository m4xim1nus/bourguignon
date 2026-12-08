// Arbre des possibilités : applique les relevés de la cuisine à toutes les pages.
// Les réponses sont gardées sur l'appareil et se transmettent par le lien
// « ?fours=2&etuve=chaud&… » (bouton de la page Vendredi soir).
(function () {
  var store;
  try { store = window.localStorage; } catch (err) { store = null; }
  var CLE_CUISINE = 'bourguignon:cuisine';
  var modele = JSON.parse(document.getElementById('questions').textContent);
  var valides = {};
  modele.questions.forEach(function (q) {
    valides[q.cle] = q.reponses.map(function (r) { return r.v; });
  });

  function lire() {
    var cfg = null;
    try { cfg = JSON.parse(store && store.getItem(CLE_CUISINE)); } catch (err) { cfg = null; }
    return cfg;
  }
  function ecrire(cfg) { if (store) store.setItem(CLE_CUISINE, JSON.stringify(cfg)); }

  // Réponses transmises par le lien : enregistrées, puis retirées de l'adresse.
  var params = new URLSearchParams(location.search);
  var recues = {};
  Object.keys(valides).forEach(function (k) {
    var v = params.get(k);
    if (v !== null && valides[k].indexOf(v) >= 0) recues[k] = v;
  });
  if (Object.keys(recues).length) {
    var base = lire() || { reponses: {} };
    Object.keys(recues).forEach(function (k) { base.reponses[k] = recues[k]; });
    base.releve = true;
    ecrire(base);
    history.replaceState(null, '', location.pathname + location.hash);
  }

  function reponses() {
    var cfg = lire();
    var r = {};
    Object.keys(modele.defaut).forEach(function (k) { r[k] = modele.defaut[k]; });
    if (cfg && cfg.reponses) Object.keys(cfg.reponses).forEach(function (k) { r[k] = cfg.reponses[k]; });
    return r;
  }

  function correspond(si, r) {
    return si.split(/\s+/).filter(Boolean).every(function (tok) {
      var i = tok.indexOf('=');
      return tok.slice(i + 1).split('|').indexOf(r[tok.slice(0, i)]) >= 0;
    });
  }

  function libelle(cle, v, champ) {
    var q = modele.questions.filter(function (x) { return x.cle === cle; })[0];
    var rep = q && q.reponses.filter(function (x) { return x.v === v; })[0];
    return rep ? rep[champ] : '';
  }

  function appliquer() {
    var r = reponses();
    document.querySelectorAll('[data-si]').forEach(function (el) {
      el.hidden = !correspond(el.dataset.si, r);
    });
    document.querySelectorAll('.t-col').forEach(function (el) {
      el.textContent = r.alarme === 'oui' ? '230 °C' : '250 °C';
    });
    document.querySelectorAll('tr[data-q]').forEach(function (tr) {
      tr.classList.toggle('choisi', r[tr.dataset.q] === tr.dataset.v);
    });
    var etat = document.getElementById('etat-cuisine');
    if (etat) {
      var cfg = lire();
      var morceaux = ['fours', 'commis'].map(function (k) { return libelle(k, r[k], 'court'); });
      Object.keys(r).forEach(function (k) {
        if (k !== 'fours' && k !== 'commis' && libelle(k, r[k], 'court')) morceaux.push(libelle(k, r[k], 'court'));
      });
      var debut = cfg && cfg.releve ? 'Cuisine relevée : ' : 'Cuisine pas encore relevée, plan supposé : ';
      etat.innerHTML = '';
      etat.appendChild(document.createTextNode(debut + morceaux.join(', ') + '. '));
      var a = document.createElement('a');
      a.href = 'vendredi.html#releves';
      a.textContent = cfg && cfg.releve ? 'Modifier' : 'Saisir les relevés';
      etat.appendChild(a);
    }
  }

  // Formulaire des relevés (page Vendredi soir).
  var form = document.getElementById('releves');
  if (form) {
    var r0 = reponses();
    form.querySelectorAll('input[type=radio]').forEach(function (input) {
      input.checked = r0[input.name] === input.value;
      input.addEventListener('change', function () {
        var cfg = lire() || { reponses: {} };
        cfg.reponses[input.name] = input.value;
        cfg.releve = true;
        ecrire(cfg);
        appliquer();
      });
    });
    var bouton = document.getElementById('copier-lien');
    var sortie = document.getElementById('lien-brigade');
    if (bouton) bouton.addEventListener('click', function () {
      var r = reponses();
      var q = Object.keys(r).map(function (k) { return k + '=' + encodeURIComponent(r[k]); }).join('&');
      var url = location.href.replace(/[^/]*([?#].*)?$/, '') + 'index.html?' + q;
      sortie.textContent = url;
      sortie.hidden = false;
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () {
        bouton.textContent = 'Lien copié';
      }, function () {});
    });
    var reset = document.getElementById('effacer-releves');
    if (reset) reset.addEventListener('click', function () {
      if (store) store.removeItem(CLE_CUISINE);
      var r = reponses();
      form.querySelectorAll('input[type=radio]').forEach(function (input) {
        input.checked = r[input.name] === input.value;
      });
      appliquer();
    });
  }

  appliquer();

  // Cases à cocher et champs libres gardés sur l'appareil.
  var page = location.pathname.split('/').pop() || 'index.html';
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
