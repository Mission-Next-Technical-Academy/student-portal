// SOC Modules 10 and 11 lesson reading (2026-12-15): each Learn It idea has a
// full reading (2–3 paragraphs, 150–250 words, key terms, Read more to a real
// module source), in slide order. Saved progress is keyed by curriculum lesson
// keys, question ids and concept ids, so those must never change. Answers are
// not asserted here.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const get = (expr) => JSON.parse(JSON.stringify(vm.runInContext(expr, ctx)));
const program = get('PROGRAMS.find((p) => p.modules && p.modules["soc-10"])');

const cases = [
  {
    key: 'soc-10', prefix: 'm10', readings: 'MODULE_TEN_LESSON_READINGS', sources: 'MODULE_TEN_SOURCES_LIST', bank: 'MODULE_TEN_QUIZ_BANKS', render: 'moduleTenLessonReadings()',
    lessons: [['soc-10-lesson-01', 15], ['soc-10-lesson-02', 15]],
    concepts: {
      'chain-of-custody-framework': ['m10-q-coc-1', 'm10-q-coc-2', 'm10-q-coc-3', 'm10-q-coc-4'],
      'hash-integrity-vs-provenance': ['m10-q-hash-1', 'm10-q-hash-2', 'm10-q-hash-3', 'm10-q-hash-4'],
      'correlation-vs-causation-timeline': ['m10-q-corr-1', 'm10-q-corr-2', 'm10-q-corr-3', 'm10-q-corr-4'],
      'attack-as-behavior-framework': ['m10-q-attack-1', 'm10-q-attack-2', 'm10-q-attack-3', 'm10-q-attack-4'],
      'bounded-conclusions-confidence': ['m10-q-bound-1', 'm10-q-bound-2', 'm10-q-bound-3', 'm10-q-bound-4'],
    },
  },
  {
    key: 'soc-11', prefix: 'm11', readings: 'MODULE_ELEVEN_LESSON_READINGS', sources: 'MODULE_ELEVEN_SOURCES_LIST', bank: 'MODULE_ELEVEN_QUIZ_BANKS', render: 'moduleElevenLessonReadings()',
    lessons: [['soc-11-lesson-01', 25], ['soc-11-lesson-02', 25], ['soc-11-lesson-03', 25]],
    concepts: {
      'shared-case-source-review': ['m11-q-source-1', 'm11-q-source-2'],
      'metrics-vs-incident-impact': ['m11-q-metrics-1', 'm11-q-metrics-2', 'm11-q-metrics-3', 'm11-q-metrics-4'],
      'distinguishing-correlation-from-causation': ['m11-q-corr-1', 'm11-q-corr-2', 'm11-q-corr-3', 'm11-q-corr-4'],
      'audience-appropriate-communication': ['m11-q-comm-1', 'm11-q-comm-2', 'm11-q-comm-3', 'm11-q-comm-4'],
      'escalation-with-ownership': ['m11-q-escal-1', 'm11-q-escal-2', 'm11-q-escal-3', 'm11-q-escal-4'],
      'closure-discipline': ['m11-q-closure-1', 'm11-q-closure-2', 'm11-q-closure-3', 'm11-q-closure-4'],
    },
  },
];

for (const c of cases) {
  // Curriculum lesson keys and instructional minutes are compliance-controlled.
  const module = program.modules[c.key];
  const items = (module.curriculumItems || []).filter((item) => /-lesson-/.test(item.key));
  assert.deepEqual(items.map((item) => [item.key, item.durationMinutes]), c.lessons, `${c.key} lesson keys and minutes unchanged`);

  // One reading per Learn It idea (bridge slide excluded), in slide order.
  const deck = get(`LearnItDecks[${JSON.stringify(c.key)}]`).filter((slide) => !slide.bridge);
  const readings = get(c.readings);
  const sourceIds = new Set(get(c.sources).map((source) => source.id));
  assert.deepEqual(readings.map((r) => r.title), deck.map((s) => s.title), `${c.key} readings follow the Learn It slides`);
  readings.forEach((reading, index) => {
    const label = `${c.key} reading ${index + 1}`;
    assert.equal(`${c.key}-lesson-0${reading.lesson}`, deck[index].objective, `${label} names its slide's curriculum lesson`);
    const paragraphs = String(reading.detail).split(/\n\s*\n/);
    const words = String(reading.detail).trim().split(/\s+/).length;
    assert.ok(paragraphs.length >= 2 && paragraphs.length <= 3, `${label} has 2–3 paragraphs`);
    assert.ok(words >= 150 && words <= 250, `${label} reading is 150–250 words (got ${words})`);
    assert.ok(reading.keyTerms.length >= 2, `${label} has key terms`);
    assert.ok(sourceIds.has(reading.readMore), `${label} readMore names a module source id`);
  });

  // The render shows every reading as paragraphs, key terms and a Read more link.
  const html = vm.runInContext(c.render, ctx);
  const count = (cls) => (html.match(new RegExp(`class="${cls}"`, 'g')) || []).length;
  assert.equal(count(`${c.prefix}-read-more`), readings.length, `${c.key} renders a Read more per reading`);
  assert.equal(count(`${c.prefix}-key-terms`), readings.length, `${c.key} renders key terms per reading`);
  assert.ok(count(`${c.prefix}-reading-para`) >= readings.length * 2, `${c.key} reading renders as paragraphs`);

  // Quiz bank: ids are saved-progress keys; option ids stay a–d.
  const bank = get(c.bank);
  assert.deepEqual(Object.fromEntries(bank.map((concept) => [concept.conceptId, concept.questions.map((q) => q.id)])), c.concepts, `${c.key} concept and question ids unchanged`);
  const letters = new Set();
  for (const q of bank.flatMap((concept) => concept.questions)) {
    assert.deepEqual(q.options.map((o) => o.id), ['a', 'b', 'c', 'd'], `${q.id} keeps option ids a–d`);
    assert.ok(q.options.some((o) => o.id === q.correctId), `${q.id} correctId is an option`);
    assert.ok(q.feedbackCorrect && q.feedbackIncorrect, `${q.id} has feedback`);
    letters.add(q.correctId);
  }
  assert.equal(letters.size, 4, `${c.key} spreads correct answers across all four positions`);
}

console.log('soc m10/m11 lesson reading: passed');
