// @ts-check
// /mesa/?evento=<código>: as plaquinhas trocam o QR do site pelo do evento, e o nome dele entra no lugar do "quem me deve?".
// sem ?evento= (ou com código que não cabe no QR), fica a plaquinha genérica do HTML. com ?lang=en, tudo em inglês.
(() => {
  const q = new URLSearchParams(location.search),
    ingles = q.get('lang') === 'en',
    marca = ingles ? 'flat broke' : 'tô lisa',
    placas = document.querySelectorAll('.placa');
  if (ingles) {
    document.documentElement.lang = 'en';
    document.documentElement.style.fontVariantLigatures = 'none'; // a VT323 junta o "fl" numa letra só
    document.title = 'flat broke · table sign';
    /** @type {Record<string, string>} */
    const textos = {
      '.dica': 'print it (ctrl+p): four per A4 sheet, just cut along the cross',
      h1: marca,
      '.sub': 'who owes me?',
      '.chamada': 'paying for the group? put it on the tab',
      '.pe': 'no app, no sign-up',
      '.url': 'tolisa.com.br/en',
    };
    for (const [onde, texto] of Object.entries(textos))
      for (const el of document.querySelectorAll(onde)) el.textContent = texto;
  }
  /** troca o QR de todas as plaquinhas; não cabe, diz que não @param {string} url @param {string} rotulo */
  const poeQr = (url, rotulo) => {
    const svg = qrSvg(url);
    if (!svg) return false;
    placas.forEach((placa) => {
      // eslint-disable-next-line no-unsanitized/property -- o svg do qrSvg (qr.js), só retângulos; o nome entra por textContent
      placa.querySelector('.qr').outerHTML = svg.replace('<svg ', '<svg class="qr" ');
      if (rotulo) placa.querySelector('.qr').setAttribute('aria-label', rotulo);
    });
    return true;
  };
  // o mesmo endereço do QR do evento no app (linkDoQr): a raiz do site, onde quer que ele esteja
  const raiz = new URL('../', location.href).href,
    code = (q.get('evento') || '').trim().toLowerCase();
  if (!code) {
    if (ingles) poeQr(raiz + 'en/', 'QR code for tolisa.com.br/en');
    return;
  }
  if (!poeQr(`${raiz}?evento=${encodeURIComponent(code)}${ingles ? '&lang=en' : ''}`, '')) return;
  // o nome vem no &nome= (o código sorteado não diz nada); os eventos de antes ainda têm ele no começo ("churras-k7f3q9")
  const velho = /-[a-z0-9]{6}$/.test(code) ? code.replace(/-[a-z0-9]{6}$/, '') : '';
  const nome = (q.get('nome') || '').trim().slice(0, 40) || velho;
  if (!nome) return;
  document.title = `${marca} · ${nome}`;
  placas.forEach((placa) => {
    placa.querySelector('.sub').textContent = nome;
  });
})();
