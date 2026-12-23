// as pastas semverba/, sextou/, fiado/ (e as velhas c/), pago/ e quitado/ só existem pro preview do link no zap (cada uma tem as
// suas og:); quem abre o link cai aqui e segue pro app com o mesmo ?evento= e &quem=
// a en/ é a mesma coisa em inglês: o link de lá abre o app em inglês
const ingles = location.pathname.startsWith('/en/') ? (location.search ? '&' : '?') + 'lang=en' : '';
location.replace('/' + location.search + ingles + location.hash);
