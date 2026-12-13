'use strict';
// Synthetic Romanian court rulings. Every person, company and case number here is invented.

const FIRST = ['Andrei', 'Maria', 'Ion', 'Elena', 'Mihai', 'Ioana', 'Vasile', 'Ana', 'Florin', 'Georgiana', 'Sorin', 'Camelia', 'Radu', 'Simona', 'Petru', 'Lavinia', 'Cătălin', 'Ștefania', 'Ovidiu', 'Mărioara'];
const LAST_A = ['Vâr', 'Cor', 'Bran', 'Mol', 'Săl', 'Dră', 'Pân', 'Grig', 'Tur', 'Lăz', 'Hor', 'Zam', 'Neg', 'Ciob', 'Ruj', 'Bâl', 'Stoi', 'Fer', 'Iov', 'Pop'];
const LAST_B = ['descu', 'neanu', 'toiu', 'aru', 'oiu', 'ilă', 'escu', 'cea', 'uleț', 'ache', 'iuc', 'an', 'eriu', 'aș', 'ovan'];
const COURTS = ['Judecătoria Arad', 'Tribunalul Brașov', 'Judecătoria Sector 3 București', 'Tribunalul Iași', 'Curtea de Apel Cluj', 'Judecătoria Focșani'];
const COMPANIES = ['SC Vasile Instal SRL', 'Banca Exemplu SA', 'SC Maria Trans SRL', 'Asociația de Proprietari Florin', 'SC Radu Construct SA', 'Primăria Comunei Mihai Viteazu', 'Casa Județeană de Pensii Arad'];

// Real leaks have a long tail: a few phrasings are everywhere, most show up once in thousands of rulings.
// So names appear in (frame x role) combinations drawn with Zipf-like frequencies, plus some one-off shapes.
const ROLES = ['reclamantului', 'pârâtului', 'inculpatului', 'petentului', 'intimatei', 'creditorului', 'debitorului', 'martorului', 'minorului', 'curatorului', 'apelantului', 'recurentei', 'contestatorului', 'moştenitorului', 'chiriaşului', 'garantului', 'tutorelui', 'condamnatului', 'suspectului', 'victimei', 'defunctului', 'soţului', 'fiicei', 'vânzătorului', 'cumpărătorului', 'donatarului', 'fideiusorului', 'administratorului', 'lichidatorului', 'mandatarului', 'coindivizarului', 'uzufructuarului', 'legatarului', 'adoptatorului', 'interzisului', 'bolnavului', 'vecinului', 'proprietarului', 'salariatului', 'pensionarului'];
const FRAMES = [
  'Admite cererea {R} {P}.', 'Respinge contestaţia {R} {P} ca tardivă.', 'Obligă la plata sumei de 900 lei către {P}, în calitate de succesor al {R}.',
  'Ia act de poziţia {R}, {P}, consemnată în încheiere.', 'Dispune citarea {R} ({P}) la domiciliu.', 'Acordă termen la cererea {R} numit {P}.',
  'Comunică raportul {R} - {P}.', 'În contradictoriu cu {P}, în calitatea {R}, admite acţiunea.', 'Constată decesul {R} {P} şi introduce moştenitorii.',
  'Pune în sarcina {R}, d-nul {P}, onorariul de 500 lei.', 'Încuviinţează audierea {R}: {P}.', 'Respinge apărările formulate în numele {R} {P}.',
  'Numitul {P} va fi înştiinţat prin intermediul {R}.', 'Atribuie bunul în lotul lui {P}.', 'Dispune ca {P} să predea cheile {R}.',
  'Autorizează vânzarea semnată de {P} în numele {R}.', 'Desface căsătoria; soţia revine la numele de „{S}”.', 'Scoate din cauză pe {P} (fostă {Q}).',
  'Amendează cu 200 lei pe d-na {P} pentru neprezentare.', 'Ia act că {P} nu se opune.',
];
const zipf = (r, n) => Math.min(n - 1, Math.floor(Math.exp(r() * Math.log(n + 1)) - 1));

const CLEAN = [
  'Admite cererea formulată de reclamanta {C} în contradictoriu cu pârâta {C2}.',
  'Amână cauza pentru lipsă de procedură. Termen la data stabilită.',
  'Respinge excepţia prescripţiei dreptului material la acţiune, invocată de pârâta {C}.',
  'Constată perimată cererea. Cu drept de recurs în 5 zile de la pronunţare.',
  'Suspendă judecata în temeiul art. 411 alin. 1 pct. 2 din Codul de procedură civilă.',
  'Dispune efectuarea unei expertize topografice asupra imobilului din strada Mihai Viteazu.',
  'Declină competenţa de soluţionare în favoarea instanţei superioare.',
  'Validează poprirea înfiinţată asupra conturilor deschise la {C}.',
  'Obligă intimata {C} să emită decizia de pensie în termen de 30 de zile.',
  'Pentru a da posibilitate părţilor să depună concluzii scrise, amână pronunţarea.',
];

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generate(count, seed) {
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const docs = [];
  for (let i = 0; i < count; i += 1) {
    const names = [];
    const person = () => {
      const last = pick(LAST_A) + pick(LAST_B);
      const first = pick(FIRST);
      const style = r();
      const full = style < 0.5 ? `${last} ${first}` : style < 0.75 ? `${first} ${last}` : style < 0.9 ? `${last.toUpperCase()} ${first}` : `${last} ${first[0]}.`;
      names.push(full);
      return full;
    };
    const named = r() < 0.45;
    const shape = named
      ? FRAMES[zipf(r, FRAMES.length)].replaceAll('{R}', ROLES[zipf(r, ROLES.length)])
      : pick(CLEAN);
    const body = shape
      .replace('{S}', () => { const s = pick(LAST_A) + pick(LAST_B); names.push(s); return s; })
      .replace('{P}', person)
      .replace('{Q}', person)
      .replace('{C2}', () => pick(COMPANIES))
      .replace('{C}', () => pick(COMPANIES));
    const head = `${pick(COURTS)}, dosar ${1000 + i}/${200 + Math.floor(r() * 90)}/2026. Soluţia pe scurt: `;
    const tail = ` Cu drept de apel în ${pick([5, 10, 15, 30])} zile de la comunicare. Pronunţată prin punerea soluţiei la dispoziţia părţilor prin mijlocirea grefei.`;
    docs.push({ id: i, text: head + body + tail, names });
  }
  return docs;
}

module.exports = { generate };
