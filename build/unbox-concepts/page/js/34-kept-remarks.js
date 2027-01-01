/* The remarks of the reader when the page opens again. The page saves its own signature, the time of the last copy, and three signatures of each place whose key is only a number: its words; its words with its address and its data-comment; and all that with the block with an id around it, or its section. When the page changed, a remark that was copied and not touched after it is put away, and each other remark goes to the place that is the only one with a signature, in this order. A signature that several places had before the change, or have after it, finds nothing. When none finds a place, the remark gets a key that no element has: it stays in the response and has no mark on the page. */
const KEY_IS_A_NUMBER = /^(at|seq|code):|^(flow|tree|mock):\d+(:|$)|^calls:calls\d|^el:s\d+(-\d+)?$|^claim:claim\d*-|^ask:ask-n?\d/;
const LOST = 'lost:';
const BLOCKS_WITH_A_TITLE = 'figure, doc-flow, doc-seq, doc-code, doc-schema, doc-tree, doc-calls, doc-mock';
let placesByWords;
const placesWith = (sign) => ((placesByWords ??= Map.groupBy(onePlaces().flatMap((t) => signsOfPlace(t).map((one) => ({ one, t }))), ({ one }) => one)).get(sign) || []).map(({ t }) => t);
const onlyPlaceWith = (signs) => [...signs].map(placesWith).find((places) => places.length === 1)?.[0];
const signsOfOnlyOne = (signs) => [...signs].map((sign) => (placesWith(sign).length > 1 ? `repeated:${sign}` : sign));
const onePlaces = () => all().filter((t) => t !== root && !isGroup(t) && !t.matches('.nw-phrase'));
function titleAround(t) {
  const block = t.parentElement?.closest(BLOCKS_WITH_A_TITLE);
  if (!block) return '';
  return ['label', 'title', 'file'].map((name) => attributeAsWritten(block, name)).find(Boolean) || $(':scope > .mk-label', written.copyOf.get(block) || block)?.textContent || '';
}
function blockAround(t) {
  const section = sectionOf(t);
  return idAround(t) || (section ? attributeAsWritten(section, 'id') || section.dataset.title : '');
}
function signsOfPlace(t) {
  const words = textAsWritten($(':scope > .src', t) || t).replace(/\s/g, '') || attributeAsWritten(t, 'data-comment') || codeOf(written.copyOf.get(t) || t).replace(/ id="[^"]*"/, '');
  const said = [t.tagName, titleAround(t), words], exact = [...said, attributeAsWritten(t, 'href'), attributeAsWritten(t, 'data-comment')];
  return [said, exact, [...exact, blockAround(t)]].map((parts) => sigOf(JSON.stringify(parts)));
}
function rekeyed(key, newKey) {
  const kind = key.slice(0, 3);
  if (kind === 'gr:') return kind + JSON.stringify([...new Set(JSON.parse(key.slice(3)).map((one) => rekeyed(one, newKey)))]);
  if (kind !== 'ph:') return newKey(key);
  const [host, start, text] = JSON.parse(key.slice(3));
  return kind + JSON.stringify([newKey(host, text), start, text]);
}
function hostOfPhrase(text) {
  const hosts = onePlaces().filter((t) => !inText(t) && isText(t) && faceOf(t).textContent.includes(text));
  const inner = hosts.filter((t) => !hosts.some((one) => one !== t && t.contains(one)));
  return inner.length === 1 ? keyOf(inner[0]) : '';
}
function wordsOfRemarks() {
  const now = Map.groupBy(onePlaces(), keyOf), signs = {};
  markKeys('').forEach((key) => rekeyed(key, (one, phrase) => {
    const [t, ...twins] = now.get(one) || [];
    if (!t) Object.assign(signs, signsIn(S.words, one, phrase));
    else if (!twins.length && KEY_IS_A_NUMBER.test(one) && !attributeAsWritten(t, 'id')) {
      signs[one] = signsOfOnlyOne(signsOfPlace(t));
      if (phrase) signs[onlyPlaceOf(phrase, one)] = hostOfPhrase(phrase) === one;
    }
    return one;
  }));
  return signs;
}
const onlyPlaceOf = (phrase, host) => `only:${host}:${phrase}`;
const signsIn = (words, one, phrase) => ({ [one]: words[one], ...(phrase && { [onlyPlaceOf(phrase, one)]: words[onlyPlaceOf(phrase, one)] }) });
const partsOf = (key) => [...picks(key).map((kind) => pickOf(kind, key)), S.comments[key]].filter(Boolean);
const laterThanTheCopy = () => Math.max(Date.now(), (S.sent?.t ?? 0) + 1);
function edited(key) {
  const newest = partsOf(key).sort((a, b) => b.t - a.t)[0];
  if (newest) newest.t = laterThanTheCopy();
}
function takeOff(key) {
  const remark = { key, asked: picks(key).map((kind) => pickOf(kind, key)), said: S.comments[key], words: {} };
  rekeyed(key, (one, phrase) => { Object.assign(remark.words, signsIn(S.words, one, phrase)); return one; });
  REQS.forEach(([k]) => delete S.reqs[reqId(k, key)]);
  delete S.gone[key];
  delete S.comments[key];
  return remark;
}
function putOn(key, { asked, said }) {
  const there = picks(key), excludes = asked.length && there.length && (asked[0].kind === 'gone') !== (there[0] === 'gone');
  if (excludes) return putOn(`${LOST}${key}:${asked[0].t}`, { asked, said });
  asked.forEach((d) => {
    const same = pickOf(d.kind, key), both = same ? { ...d, ...same, why: [...new Set([...(d.why || []), ...(same.why || [])])] } : d;
    if (d.kind === 'gone') S.gone[key] = both; else S.reqs[reqId(d.kind, key)] = both;
  });
  if (said) S.comments[key] = S.comments[key] ? { ...S.comments[key], text: `${said.text}\n${S.comments[key].text}` } : said;
  return key;
}
function setDown(remarks) {
  const found = new Map();
  const keys = remarks.map((remark) => {
    let byWords = false, inOtherWords = false;
    const key = putOn(rekeyed(remark.key, (one, phrase) => {
      const signs = remark.words[one];
      if (!signs) return one;
      byWords = true;
      const place = onlyPlaceWith(signs);
      if (place) return keyOf(place);
      const host = remark.words[onlyPlaceOf(phrase, one)] && hostOfPhrase(phrase);
      if (host) { inOtherWords = true; return host; }
      const lost = one.startsWith(LOST) ? one : `${LOST}${one}:${signs}`;
      S.words[lost] = signsOfOnlyOne(signs);
      if (phrase) S.words[onlyPlaceOf(phrase, lost)] = remark.words[onlyPlaceOf(phrase, one)];
      return lost;
    }), remark);
    if (byWords) found.set(key, inOtherWords);
    return key;
  });
  restorePhrases();
  restoreGroups();
  found.forEach((inOtherWords, key) => {
    const t = all().find((one) => keyOf(one) === key), places = t ? placesOf(t) : [];
    partsOf(key).forEach((d) => { if (d.places.length === places.length) d.places = places.map((place, i) => ({ ...place, hash: inOtherWords ? 'other words' : d.places[i].hash })); });
  });
  return keys;
}
function settleRemarks() {
  const isSent = (key) => partsOf(key).every((d) => d.t <= S.sent.t);
  if (S.sent && S.sent.page !== written.sign) S.away.push(...markKeys('').filter(isSent).map(takeOff));
  setDown(S.loaded && S.loaded.page !== written.sign ? markKeys('').map(takeOff) : []);
}
function bringBack() {
  const remarks = S.away.reverse();
  S.away = [];
  setDown(remarks).forEach(edited);
  save();
}
