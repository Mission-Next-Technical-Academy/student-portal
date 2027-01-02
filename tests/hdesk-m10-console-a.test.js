'use strict';
/* Help Desk simulator: Module 10 (key its-08), console A (ui/helpdesk.js
 * "Remote sessions"): the Remote Support screen with Quick Assist and
 * Northstar's Remote Support tool, the session states, the session panel
 * (timer, remote screen, Say to the user, Ask the user, System info, Event
 * log, the command console, End session), the session log line on the
 * ticket's activity, a PC's clock, time source, secure channel and sign-in
 * message on its machine fixture, and the typed lines w32tm /query /status,
 * w32tm /resync, Test-ComputerSecureChannel, Get-Date, Get-WinEvent -LogName
 * System and the refused domain-membership commands.
 *
 * Every feature is tried on test-only tickets and sets defined here (HD-99xx,
 * TEST- names), never in ui/helpdesk-data.js. No Module 10 content. Every
 * older ticket, set and Prove shift must look and behave as before: the
 * Remote Support screen, the Windows Desktop and the command answers are
 * pinned against master. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
const sha = (text) => crypto.createHash('sha256').update(String(text)).digest('hex');
const FIXED = Date.parse('2026-08-20T08:40:00Z');
class FixedDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
  toLocaleString() { return this.toISOString(); }
  toLocaleDateString() { return this.toISOString().slice(0, 10); }
  toLocaleTimeString() { return this.toISOString().slice(11, 16); }
}
function seededMath() {
  let seed = 9;
  const math = Object.create(Math);
  math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  return math;
}
const store = (initial) => {
  const map = new Map(initial || []);
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim({ url = 'https://academy.test/sim/#/helpdesk/tickets', withTest = true, local = store() } = {}) {
  const u = new URL(url);
  const toasts = [];
  const fields = {};
  const ctx = {
    console, URL, URLSearchParams, JSON, Math: seededMath(), Date: FixedDate,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => (Object.prototype.hasOwnProperty.call(fields, id) ? { value: fields[id] } : null), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: local, sessionStorage: store(),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {}, confirm: () => true,
    toast: (text) => toasts.push(text), render: () => {}, navigate: (hash) => { ctx.location.hash = hash; },
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: {}, PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('helpdesk-data.js'), ctx, { filename: 'helpdesk-data.js' });
  if (withTest) addTestData(ctx);
  vm.runInContext(read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  const type = (id, value, code) => { fields[id] = value; try { return run(code); } finally { delete fields[id]; } };
  return {
    ctx, toasts, run, type,
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
    ps: (command) => run(`hdPowerShellOutput(${j(command)})`),
    shell: (command) => type('hd-ps-input', command, 'hdRunPowerShell({ preventDefault() {} })'),
    on: (computer) => run(`hdState.selectedComputer = ${j(computer)}; hdState.machineView = { computer:${j(computer)} }`),
  };
}
const proveUrl = (key) => `https://academy.test/sim/?prove=${key}&student=student-m10a#/helpdesk/tickets`;

/* ---------- Master's output, pinned ----------
 * Every older shift (the shared queue, each practice set, each coached set
 * and each Prove shift): the Remote Support screen, and on the shift's own
 * computer and every computer with machine state, the Windows Desktop and
 * every command this part adds, typed in order with the machine state after
 * each. Computed on master at f733f36 with
 * `node tests/hdesk-m10-console-a.test.js --print-pins`. */
const PIN_COMMANDS = [
  'w32tm /query /status', 'w32tm /resync', 'Test-ComputerSecureChannel', 'Test-ComputerSecureChannel -Repair',
  'Reset-ComputerMachinePassword', 'Remove-Computer', 'Add-Computer -DomainName northstar.example', 'Get-Date',
  'Get-WinEvent -LogName System -MaxEvents 20', 'Test-NetConnection NS-DC01 -Port 3389', 'Test-NetConnection NS-DC01 -Port 22', 'Get-Help',
];
// Module 10's own sets and shift, added by later parts, turn these on.
// its-03-guided-ab and -b (added 2026-12-27): tests/hdesk-m05-sim.test.js.
// its-04-guided-de (added 2026-12-28): tests/hdesk-m09-training-router.test.js.
// its-07-guided-abc (added 2026-12-29): tests/hdesk-m06-guided-lab.test.js.
const MODULE_10_SETS = ['its-04-guided-de', 'its-08', 'its-08-guided', 'its-09', 'its-09-guided', 'its-12', 'its-03-guided-ab', 'its-03-guided-b', 'its-02-guided-abcd', 'its-07-guided-abc', 'its-06-guided-abcd'];
function shiftsOf(plain) {
  const shifts = [{ name: 'shared', make: () => sim({ withTest: false }) }];
  Object.keys(plain.run('HD_PRACTICE_SETS')).filter((k) => !MODULE_10_SETS.includes(k)).forEach((key) => shifts.push({ name: `practice:${key}`, make: () => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, withTest: false }) }));
  Object.keys(plain.run('HD_COACHED_SETS')).filter((k) => !MODULE_10_SETS.includes(k) && k !== 'its-05-guided-abcd' /* Module 7's parts=2 set, new 2026-12-29: no older pins */).forEach((key) => shifts.push({ name: `coached:${key}`, make: () => { const tab = sim({ withTest: false }); assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true); return tab; } }));
  Object.keys(plain.run('HD_PROVE_SHIFTS')).filter((k) => !MODULE_10_SETS.includes(k)).forEach((key) => shifts.push({ name: `prove:${key}`, make: () => sim({ url: proveUrl(key), withTest: false }) }));
  return shifts;
}
function pinsOf(make) {
  const out = {};
  const first = make();
  const home = first.run('hdState.selectedComputer');
  const tickets = first.run('hdState.tickets.map((t) => t.id)');
  const computers = [...new Set([home, ...first.run('Object.keys(hdState.machines || {})')])];
  const remote = [first.view('helpdesk/remote-support')];
  const ticketScreens = [];
  for (const id of tickets) { ticketScreens.push(first.open(id)); remote.push(first.view('helpdesk/remote-support')); }
  out.remote = sha(remote.map(sha).join(','));
  out.tickets = sha(ticketScreens.map(sha).join(','));
  const state = (tab) => tab.run('JSON.stringify([hdState.machines || {}, hdState.computerOverrides || {}, hdState.tickets.map((t) => [t.troubleshootingHistory, t.consoleState || null]), hdState.prove || null, hdState.practiceLog || [], hdState.powershell || []])');
  const screens = [];
  const commands = [];
  for (const computer of computers) {
    const tab = make();
    tab.on(computer);
    for (const route of ['helpdesk/windows', 'helpdesk/event-viewer', 'helpdesk/virtual-desktops']) screens.push(sha(tab.view(route)));
    for (const command of PIN_COMMANDS) {
      commands.push(sha(tab.ps(command)));
      commands.push(sha(state(tab)));
    }
    // Through the PowerShell screen, as a student types it.
    for (const command of ['w32tm /query /status', 'Test-ComputerSecureChannel']) { commands.push(sha(tab.shell(command))); commands.push(sha(state(tab))); }
    screens.push(sha(tab.view('helpdesk/powershell')));
  }
  out.screens = sha(screens.join(','));
  out.commands = sha(commands.join(','));
  return out;
}
function allPins() {
  const plain = sim({ withTest: false });
  const pins = {};
  for (const shift of shiftsOf(plain)) pins[shift.name] = pinsOf(shift.make);
  return pins;
}
if (process.argv.includes('--print-pins')) {
  console.log(JSON.stringify(allPins(), null, 1));
  process.exit(0);
}
// prove:its-03 re-pinned 2026-12-28: Module 5's graded ticket, version 2 (its own
// screens, services, tasks, clock and chat). No other pin moved.
// prove:its-10 re-pinned 2026-12-28: Module 2's graded queue, version 2 (two
// fields on each ticket, Assets, one new ticket sentence). No other pin moved.
// coached:its-11-guided and -ab tickets re-pinned 2026-12-29: the Warm handoff
// button takes the choice style, so a long team name wraps. With the old style
// put back, the old pins pass: only the style moved.
const PINNED = {
  // tickets re-pinned 2026-12-17 (shared and practice:its-01): HD-2152's pre-set
  // priority is now its Impact x Urgency result, P4 (5 business days). Only that
  // ticket moved; every other hash is unchanged.
  // tickets re-pinned 2026-12-04: older tickets now show the Northstar SLA target
  // and countdown. Only the rendered SLA text moved; screen and command hashes are unchanged.
  // Re-pinned 2026-11-27 by Module 10's sim part (shared, practice:its-01 and
  // coached:its-06-extension only): HD-2110 and HD-2111 left the shared shift
  // (ownSet), and five new templates move the other tickets' seeded created
  // times. Every screen hash and every other shift is unchanged.
  shared: { remote: 'b5b93d70dbbf41593bad663bb7daf4560be1d7c6c6b2c47f20009b21a50d7b76', tickets: '454b2299421bd7723e6763afd3a315be2f73fc78436c6b50c9028d12675e2ab4', screens: '1b0fb5102ea36b8523ab67948ba3f303b7c174b95c9d91b42b9197b91b6321b4', commands: '16c1898412392dfab7a4e1a1ff2897a03d3d3a0cd391b79ed35a3b9510891a68' },
  // tickets re-pinned 2026-12-28: Module 11's ticket 11-E left the data, so this
  // shift's ticket order and ages moved. The other hashes are unchanged.
  'practice:its-01': { remote: '870914a594883a7d2327743e235af0e6ce9344b4ad204656d46db4d9f59d1a6c', tickets: '895436878b139b9ac4e35de7da1e602d6d8b1af109d21fd6f75a6e064691b528', screens: '5409d076eb209500527ac210fac34081238bd6c1e3ef03b2f5e2d7755c6d9886', commands: '19eefce6a9e5683e2ca242185ff6d7f26e12587782bdca9b8d15a02eb05e3c9f' },
  'practice:its-10': { remote: 'b337f6fb1967ac9fa3d9f87739f3d036fa49573604502cb483c07de31c908010', tickets: 'b4fe9768e5552dab2bc6bb4f4a474b20b55137c7da481888accc89fe4534f166', screens: 'e15de16f803ef57312c60e71c597cf5044e6adcdd65438c6c4d7585b168a1296', commands: '041cc6550adfc8a261a0f886f4b38ca780877f577d8a7e36acc4e9a087d5c845' },
  'practice:its-11': { remote: '8841a0bfb6d2a4a498226299652208c81fcd43f26f460390fd5194628feeb139', tickets: 'bfcbb75c11cbabf5ad088fd4e080a60245c2151a678662de49be11309a1fe0a6', screens: 'e15de16f803ef57312c60e71c597cf5044e6adcdd65438c6c4d7585b168a1296', commands: 'e1a6a7b46bbe684a558d7e93654a05f626546c89baf86aba729327d3ce699f5c' },
  'practice:its-02': { remote: '870914a594883a7d2327743e235af0e6ce9344b4ad204656d46db4d9f59d1a6c', tickets: '696e56d4937e87fc333d22ae438eac7850bbad5c5ad223a5d5d66eeefcf5302e', screens: '974164b8e84c83cbf5dde3e6528554354f8a92c29d44748d9a6c313dee6a7bc3', commands: '5bce44d96746108fdcbf8a69f45fe981fc8f6ad1123d2091ee1544c3cf4d319e' },
  'practice:its-03': { remote: '8533a307c5529b2534562c1212301095a30d604f28537e6a7a06bcf7ae4c2adf', tickets: 'c5d37301171b11926ee28b9c23dcb600d30c13039349a66485d3c6e96e7e8e8a', screens: '0676d6e81e7e966e62e7fd56381b2740f7184a9d1cd7b847ed8ef000f952b5de', commands: '663beee7fffdb4ac684c8f98bd20a5558ea526f9b2f83cff61ecb9d141cf324a' },
  'practice:its-07': { remote: '8841a0bfb6d2a4a498226299652208c81fcd43f26f460390fd5194628feeb139', tickets: '3ac833119ed0c7947190d3f44df94e4c5b16f0fd7e28b5a7138b845734e73fbe', screens: '229e2b3b2eaad790186fc140f5dd1ed6f494740ccb1529acdedfb7413a6da1e0', commands: '3407889dc9dfa49f02c7741a09054fe80460baf5247fbe4a6aea4573fc94b101' },
  // its-05 re-pinned 2026-12-29: ticket 7-C was removed from the set.
  'practice:its-05': { remote: '020967a48de3514b57413bc2dd94f664ed0baed112894c0a9f3cdb1cff0e2694', tickets: 'f33e774dde8f4376884c085bccd94b4f97554aa78cfe970a6ecb4aced973e8ff', screens: '79a1cc71d2c9cd66437cb9d08e872dcfc2f0ddefedded8dbb71c17a94ef3645a', commands: '16e2d3c3f5f58b3be2e21a4db432e5338017ad875b746f8714dba5c8118c94c7' },
  'practice:its-06': { remote: '7f0ba7c82d2ab4a9bd486d4c6038f2f66415d72247a76a2cfed38f8ea01ce425', tickets: '12b83fe79be86815ed48071bb15c9c804a84df176083307d53a37ca10bf8e6af', screens: 'fc654674cd163a6038db59962bc45873fa045be67759f301d07d694f0645777f', commands: '3ac7e278faacef9ad60f4e9c46e3fece38178deb99f8882c5c10a4f96b8663ad' },
  'practice:its-04': { remote: '6d012a6f7827b775de8ba2f1dd482d25022d8f9ecab2d5f61152ae60d74005a1', tickets: 'e4036bac5e79663c4c010304b29f86b3372904ebb0fc5cbc92d2e7ff746ef985', screens: '5d520895414238a3de1f8621c6a8bbe6c022a7bbc15e8e8252db637ec2c86c00', commands: 'fe4a7f850b6d2bdd920151c9665e53bde15928a3de86c3921865f6956043f1b0' },
  'coached:its-10-guided': { remote: '8533a307c5529b2534562c1212301095a30d604f28537e6a7a06bcf7ae4c2adf', tickets: '9f63b0330bc584796b9bf859efbfd04632da47a34ed0ac11bc722a9911bd709f', screens: 'e15de16f803ef57312c60e71c597cf5044e6adcdd65438c6c4d7585b168a1296', commands: '3ad810df4fb51f9ba4c739db6c8fa40fbe33d334d6f038f8385bb2a428e68b48' },
  'coached:its-11-guided': { remote: 'c89d2f07d5288e8853b9146dcc42eaa3ecdce4aa13661ff6f62c169de959c467', tickets: 'c640823bc6a659bb60563529ee3bd4bd9ee3100507473d3795d2bbd4f2e6448e', screens: 'e15de16f803ef57312c60e71c597cf5044e6adcdd65438c6c4d7585b168a1296', commands: 'd8c4421ebb52c7e9c68b794788e8b85bc99cb77ba2579421159f3e9e3cbcb67e' },
  // 2026-12-28: Module 3's two-part lab (parts=2).
  'coached:its-11-guided-ab': { remote: 'ddcc9d43bfec0db1fd82651c45e2cabe791f5b5267bb5c67ba7fbeeaf23bffd1', tickets: '4e66c237608048408b60edb24c515a8a38d029bfb88ccf5e8747fe91b2f8e0a8', screens: 'dcfb68799c71b8266cdfbe88d6acb6ca9312084c336b4a5091a2699b05822355', commands: 'b1b48fcc0dfcb2c0c1eaee3cf01ee233a094a08685c672db41e1aa7c96dac66f' },
  'coached:its-02-guided': { remote: 'c89d2f07d5288e8853b9146dcc42eaa3ecdce4aa13661ff6f62c169de959c467', tickets: 'f24cbc2e027776c4349ecf8fc6bb9c8da047ed44a5f0a57b79048cd981493d04', screens: '47bd9742c592ab48e2df24395c53b16ef8992ba7c06f221b450985321db5bfc0', commands: '5f85c5d9096b28ccc2574746294b57b55cd9ee593bd0cfb3f1f5d9fdfa371d30' },
  'coached:its-02-server': { remote: 'c89d2f07d5288e8853b9146dcc42eaa3ecdce4aa13661ff6f62c169de959c467', tickets: '7b6737e2c6bfcefdc900b693477dff084e3c57cc68f687d4a563d5c6257dc9bd', screens: '34a8246ca7566a0ff396ae7db7f862f56c3c83b4dd21e97b2aa1ce07355c94fd', commands: 'd8c4421ebb52c7e9c68b794788e8b85bc99cb77ba2579421159f3e9e3cbcb67e' },
  'coached:its-03-guided': { remote: 'c89d2f07d5288e8853b9146dcc42eaa3ecdce4aa13661ff6f62c169de959c467', tickets: 'a4df00113fce6cb3b6e1975762ff122648c467778e19a28227f2bd84cc519a7a', screens: '13532237a8035f4e39bc47b6a59051c214e4e9b8b1f7dbbe48630fa28000b5af', commands: '44bd638d0e379602904fc850deddcac18f7281a8c6e3ddd0b0c67ccd85167317' },
  'coached:its-07-guided': { remote: 'c89d2f07d5288e8853b9146dcc42eaa3ecdce4aa13661ff6f62c169de959c467', tickets: 'f66312c7db71dcc839cebff4ae66801379ec2ae087ae50812d26b8bc96196e49', screens: '7dd158ec5c9a2ea0a3c71d4c6edbc29ae5d26742f9855efccf56f3963cd4184e', commands: 'abedfd1783cb317864a4181c3953ee5b057762cf7c16df217c8b8557299d22bb' },
  'coached:its-05-guided': { remote: 'c89d2f07d5288e8853b9146dcc42eaa3ecdce4aa13661ff6f62c169de959c467', tickets: '88fb97f6820aa7a59da11395aa39374accb32d9e61f54c7f7701dda63486da3b', screens: 'b07b70acb5f0d7eb54a33eb0529da22fc27355e763fb31dffe23321c5b3e6dd4', commands: '9468732cbf419c354c9b41d5ecc3f08bc4a2aaf30def771c1a6cb04437233faa' },
  'coached:its-06-guided': { remote: '2984f654c8a18082739bb004d6c6e1f0942ac415efd8780ccf7e4d76616a3232', tickets: '2ae0993dce8216eb931d06cc32008ded887577e60e9f360db52a2ef3bb150ef4', screens: 'dfe65470ce7c3f8dcf2b08ce7e019c97cecc90799909a297503e0af24f502f88', commands: 'c07d038197a861e802247b492637428a7115a42471233b3035ac029e633b4bdd' },
  'coached:its-06-extension': { remote: 'c89d2f07d5288e8853b9146dcc42eaa3ecdce4aa13661ff6f62c169de959c467', tickets: '4f682ebe424dfef36770052d0b098fdf2d51442f49490c0559ccab9fc5c0aee8', screens: 'eeb5ef46fd9c158576bcc3d569322e2e05912dea0a4c7ba45a654933ef9247bb', commands: '925219a51feda1c33bfad8006663916c579ceb1bb3312e2fec18d43dc4187a79' },
  'coached:its-04-guided': { remote: 'cb397e6a46f76b5a3afe90e9e6ce67c115758d95ceb42d228eccd5d65252b271', tickets: '2995e632a7df29c8d9fd1fe98f9edddc8adf52540795429fb3c8899d0b411f38', screens: '1d0c850ae447dac53bb9c3e440d466a3031e974edb45ce217063f026bf68dca4', commands: 'abb52c5fe948a9dee37a3c9ad331da42fef467224a164ef98b9988fa7e8aaff6' },
  // tickets re-pinned 2026-12-08 for prove: shifts only: the decision choices
  // moved into the Close the ticket card. Screen and command hashes unchanged.
  'prove:its-01': { remote: 'a926ccd6f46af16e358deaa094d65ea48c3a43b53a96dae4168efc59ba6c33af', tickets: 'f26ad40b44e4f2ad3308dc418093d0875ee42f1ac21590824b40dc6061bff428', screens: '27d7ce5caca5f2d1d43ac6c714113b306ded45bc038331c669875b5a187341c8', commands: 'e086f3258532b7b168aa403ac22202176e342403c32d9066bb582e976ae6f603' },
  'prove:its-10': { remote: 'b337f6fb1967ac9fa3d9f87739f3d036fa49573604502cb483c07de31c908010', tickets: 'd4b1d62f4de209017d297409cd53510663c2be1cb98faa4ea599db6bb4ff2a73', screens: '25d8f6a239e0aa5398a0598d1bb166846ba98bcf4db50e86c6124acd0cd9d609', commands: '41bdc0e11e57d5dacf6fd86faae598e25587d7ab93f9d8ea8a3bea8bd526e54d' },
  // prove:its-11 re-pinned 2026-12-28: Module 3's graded ticket, version 2.
  'prove:its-11': { remote: '5c2fb7dacc24b73bf97626b4f59fe9b24ff05bede055ec6a9213cf19aa80a441', tickets: '4a60aa7240c4637dfae5026f6fec55a3061fb2efbaddd4fb02de1ca74b526559', screens: 'c63a3f02e18ad7c6ce0491e5ce924aef90a8424c3ad68c3e0262146d1330eeda', commands: '6ff6d7a1801302f7fa9cc8e09cd0d60b83bb43ee428696e3cdcc8768b08ff2f3' },
  'prove:its-02': { remote: 'be597fc83c7bb648b1edebbfea303050ce422d05ebcb87e64283f34103f83d46', tickets: '348dd0d926e4649c41210aa94af886850d7cdb16527faccbe2c1f4cdebf33fab', screens: '29a57ad9051e2b3b76b14f812b9562a2ace21237f76792885fbb2112bded1ed0', commands: 'ad0737b5b9ff47928aa109fe5bcf6b9dcba961c58502bd89529ea94dc5980489' }, // re-pinned 2026-12-28: Module 4's graded ticket, version 2
  'prove:its-03': { remote: 'b826e6e2d8a284bc837209949238fea90d5247ae4f792e9937ff70530b4b82c8', tickets: '1c1c29b428577873512e033ca44b4a98390178984537311b193c8b443e36f6b8', screens: '5229fe7f4209a20748730668e6534306ee456d5cf6a48bf9fc09700d05ecee6e', commands: '11b2c7a27351464a7a46e60bd516189309a450b1c6789552b23d8bfad067f950' },
  // prove:its-07 re-pinned 2026-12-29: Module 6's graded ticket, version 2.
  'prove:its-07': { remote: '7d94d79a7f0e7fd9d6e7f9334f64c8ce0004c0623851b9a6f8ba7573b681d257', tickets: '044722e539b7e0758a91f2d875eaf94dbeed10b4386a08095c0ea2764095b65c', screens: 'd6bae2f6a49590c81101dceec6a20fb57315b9c3f23f9d34bcc046baeb6384b0', commands: '29d6592de01156041b432f34c8529864ab8a4cbae99a8b4621c3b60374059c1b' },
  'prove:its-05': { remote: 'd787e2f47461dc8db50c3862403f2eadb66148ce8caf639918c86f211991ecea', tickets: '26e1317b1d7c526709aa743dcb40a985b5e0de97f2e05d09f3f3a54a748f2edd', screens: 'c393527ce5f4be509dc20ca7824d4cada92b18ce9ea69ed3bbe743c554b26de5', commands: 'a321e9f31cac50ca2bd1a5295c514181a30e36c20374d508012f63f2ca914e75' }, // re-pinned 2026-12-30: Module 7's graded ticket, version 2
  // prove:its-06 re-pinned 2027-01-01: Module 8's graded ticket, version 2.
  'prove:its-06': { remote: '1ae8f7fa03d202ec09c580c1fe861ee080da912783e68efb73aaf6f963747b47', tickets: 'b3900ce264fccad264db65e392ea955733119df9da7eec95c141561bd158a20a', screens: '6ea088757e09617420c450b24568a0ef29a28b736da12110c0aabc92943c2a3c', commands: '949d6b0ec0737b2ad5120218a21d93d45fa245ae8d75f038d90ac882190dafc1' },
  // prove:its-04 re-pinned 2027-01-01: Module 9's graded ticket, version 2.
  'prove:its-04': { remote: '59d082246d43c1efcab0fbff9a0f6d573ac489aa3393940d836b8d03ac421b04', tickets: '82b2eb376ec86743da1a8bc60bdad931dc02d734a812f019a96c08b8aaabf510', screens: 'e3693f8ba47e89e9864ec5c2144cd604343c924ee78cda796fc8bcad8c2dd3a7', commands: 'd9252e734ff6ef8bde717bb66e8c58778d1c90dabefa1d0d7e1f032a7d1bef4c' },
};
// Every older shift looks and answers exactly as on master, with no new key.
function testOldShiftsUnchanged() {
  const plain = sim({ withTest: false });
  const shifts = shiftsOf(plain);
  assert.equal(shifts.length, Object.keys(PINNED).length, 'every pinned shift still exists');
  for (const shift of shifts) {
    const pins = PINNED[shift.name];
    assert.ok(pins, `${shift.name} has pins`);
    assert.deepEqual(pinsOf(shift.make), pins, `${shift.name} unchanged`);
  }
}
/* ---------- Test-only tickets, sets and a Prove shift ---------- */
const base = (spec) => ({
  department: 'Operations', category: 'Incident', subcategory: 'General', priority: 'P4', businessImpact: '', sla: '',
  createdMinutesAgo: 10, symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true, ...spec,
});
const PC = (name, user) => ({ name, user, os: 'Windows 11 Enterprise 24H2', ip: '10.20.10.150', ou: 'OU=Operations,OU=Workstations', trust: 'Healthy', bitlocker: 'Protected', lastSeen: '1 minute ago', health: 'Healthy' });
// Module 09's corporate network fixture (its test's TEST-LT-04), for ping,
// nslookup and Test-NetConnection inside the command console.
const CORP_NET = { adapters: [{ name: 'Ethernet', kind: 'Ethernet', description: 'TEST Ethernet Controller', media: 'Connected', speed: '1 Gbps', mac: '3C-52-82-00-00-52',
  ip: { dhcp: true, address: '10.20.10.150', mask: '255.255.255.0', gateway: '10.20.10.1', dnsServers: ['10.20.0.10', '10.20.0.11'], dhcpServer: '10.20.0.20' } }],
  routes: { corp: [{ address: '10.20.255.1' }] }, publicDns: {} };
const TRUST_ERROR = 'The trust relationship between this workstation and the primary domain failed.';
const MACHINES = {
  // Signed in, docked: Quick Assist.
  'TEST-LT-51': { remote: { agent: 'Online', desktop: 'Teams, Excel and a personal email tab are open', asks: [
    { id: 'close-personal', label: 'Please close anything personal', answer: 'Done. Just Teams and Excel open now.', desktop: 'Teams and Excel are open' },
    { id: 'test-call', label: 'Please make a Teams test call', answer: 'I can hear myself back.' }] } },
  // At the sign-in screen with a broken trust; clock healthy.
  'TEST-LT-52': { remote: { agent: 'Online', signedIn: false, lastStart: 'Today 08:41', asks: [{ id: 'what-changed', label: 'What changed?', answer: 'Desktop Support restored it yesterday.' }] },
    signInMessage: TRUST_ERROR, secureChannel: false, clock: { source: 'NS-DC01.northstar.example', lastSyncMinutesAgo: 2 }, network: CORP_NET,
    events: { system: [{ level: 'Error', time: 'Today 08:42', source: 'NETLOGON', id: '3210', message: 'Failed to authenticate with domain controller NS-DC01.' }] } },
  // A test PC whose clock is far off, at the sign-in screen; the trust is fine.
  'TEST-WS-53': { remote: { agent: 'Online', signedIn: false, asks: [{ id: 'try', label: 'TEST: try again', answer: 'Same message.', ifClockCorrect: { answer: 'TEST: signed in.', signIn: true } }] },
    signInMessage: 'TEST sign-in refused.', secureChannel: true, clock: { shown: '2024-03-05T07:30:00Z', source: 'Local CMOS Clock', synced: false } },
  'TEST-WS-54': { remote: { agent: 'Offline', offlineSince: 'Yesterday 17:42' } },
  'TEST-LT-55': { remote: { agent: 'Online', allow: false } },
  // Module 5's machine model only: no new key.
  'TEST-LT-56': { events: { system: [{ level: 'Warning', time: 'Today 08:30', source: 'TEST', id: '9', message: 'TEST event.' }] } },
};
const at = (time) => `2026-08-20T${time}:00Z`;
const ticketFor = (id, computer, extra) => base({ id, number: `INC00${id.slice(3)}`, requester: 'Maya Chen', createdAt: at('08:55'), description: `TEST ${computer}`, console: { machines: { [computer]: MACHINES[computer] }, ...(extra || {}) } });
const TICKETS = [
  ticketFor('HD-9951', 'TEST-LT-51'), ticketFor('HD-9952', 'TEST-LT-52'), ticketFor('HD-9953', 'TEST-WS-53'),
  ticketFor('HD-9954', 'TEST-WS-54'), ticketFor('HD-9955', 'TEST-LT-55'), ticketFor('HD-9956', 'TEST-LT-56'),
  ticketFor('HD-9957', 'TEST-LT-52', { criticalActions: [{ action: 'remote-unattended', text: 'TEST: never connect without asking on a person\'s PC.' }] }),
];
const COMPUTERS = Object.keys(MACHINES).map((name) => PC(name, 'Maya Chen'));
const SETS = {
  // A fixed shift clock that is not the test's own clock.
  'test-remote': { title: 'Test remote sessions', tickets: ['HD-9951', 'HD-9952', 'HD-9953', 'HD-9954', 'HD-9955', 'HD-9956'], now: '2026-08-20T09:00:00Z', computers: COMPUTERS },
  'test-unattended': { title: 'Test unattended', tickets: ['HD-9957'], now: '2026-08-20T09:00:00Z', computers: COMPUTERS },
  'test-old': { title: 'Test older ticket', tickets: ['HD-9956'], now: '2026-08-20T09:00:00Z', computers: COMPUTERS },
};
function addTestData(ctx) {
  ctx.__test = { tickets: TICKETS, sets: SETS, machine: MACHINES['TEST-WS-53'], pc: PC('TEST-WS-53', 'Maya Chen') };
  vm.runInContext(`__test.tickets.forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(t)))));
    Object.assign(HD_PRACTICE_SETS, JSON.parse(JSON.stringify(__test.sets)));
    // A test Prove shift: Module 09's, with one PC carrying remote state.
    HD_PROVE_SHIFTS['test-m10'] = { ...JSON.parse(JSON.stringify(HD_PROVE_SHIFTS['its-04'])), labKey:'lab-test-m10-prove', selectedComputer:'TEST-WS-53',
      computers:[JSON.parse(JSON.stringify(__test.pc))], machines:{ 'TEST-WS-53':JSON.parse(JSON.stringify(__test.machine)) } };`, ctx);
}
const setSim = (key) => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets` });
const json = (tab, code) => JSON.parse(tab.run(`JSON.stringify(${code})`));
const remote = (tab, id) => json(tab, `hdTicketById(${JSON.stringify(id)}).consoleState.remote`);
const actions = (tab, id) => json(tab, `hdTicketById(${JSON.stringify(id)}).consoleState.actions`).map((a) => a.id);
const history = (tab, id) => json(tab, `hdTicketById(${JSON.stringify(id)}).troubleshootingHistory`).map((h) => h.action);
const seen = (tab, name) => json(tab, `(hdMachine(${JSON.stringify(name)}).seen || [])`);
const say = (tab, text) => tab.type('hd-remote-say', text, 'hdRemoteSay({ preventDefault() {} })');
const cmd = (tab, text) => { tab.type('hd-remote-cmd', text, 'hdRemoteRun({ preventDefault() {} })'); const rows = json(tab, 'hdRemoteActive(hdRemoteState(hdRemoteWorkTicket())).commands'); return rows[rows.length - 1].output; };
const find = (tab, name) => tab.type('hd-remote-find', name, 'hdRemoteFind({ preventDefault() {} })');
const onTicket = (id, key = 'test-remote') => { const tab = setSim(key); tab.open(id); return tab; };

// The placeholder stays exactly as master's when no PC turns sessions on,
// and a Module 5 machine with no new key answers every new line as before.
function testOlderTicketUnchanged() {
  const tab = onTicket('HD-9956', 'test-old');
  assert.equal(tab.run('hdRemoteOn()'), false);
  const screen = tab.view('helpdesk/remote-support');
  assert.equal(screen, tab.run('hdRemotePlaceholder()'));
  assert.match(screen, /Request Session Consent/);
  assert.match(screen, /Remote-support checklist/);
  tab.on('TEST-LT-56');
  const before = tab.run('JSON.stringify(hdState.machines)');
  for (const line of ['w32tm /query /status', 'w32tm /resync', 'Test-ComputerSecureChannel', 'Reset-ComputerMachinePassword', 'Remove-Computer']) {
    assert.equal(tab.ps(line), `The term '${line}' is outside this training shell. Type Get-Help for supported commands.`, line);
  }
  assert.match(tab.ps('Get-WinEvent -LogName System -MaxEvents 20'), /TEST event\./);
  assert.equal(tab.run('JSON.stringify(hdState.machines)'), before, 'no seen key or action added');
  assert.doesNotMatch(tab.ps('Get-Help'), /w32tm/);
  assert.equal(json(tab, '(hdTicketById("HD-9956").consoleState || { actions:[] }).actions').length, 0);
}

// Quick Assist: Code sent → Waiting for permission → Connected (full control).
function testQuickAssist() {
  const tab = onTicket('HD-9951');
  assert.equal(tab.run('hdRemoteOn()'), true);
  let screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-remote-tool="quick-assist"/);
  assert.match(screen, /data-hd-remote-tool="remote-support"/);
  assert.match(screen, /data-hd-qa-start/);
  assert.doesNotMatch(screen, /Request session consent/);
  // The opening script, before connecting; the checker names what's missing.
  say(tab, "Thanks for confirming your employee ID, you're verified.");
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-remote-opening="verify"[^>]*>Opening script: ✓ verify · ✗ consent · ✗ privacy · ✗ narration\. Missing: consent, privacy, narration\./);
  say(tab, "May I connect to your computer? Please close anything personal first, and I'll tell you what I'm doing as I go.");
  assert.deepEqual(tab.run('JSON.stringify(hdRemoteOpening(hdTicketById("HD-9951")))'), JSON.stringify({ found: ['verify', 'consent', 'privacy', 'narration'], missing: [], said: true }));
  tab.run('hdRemoteQuickAssist()');
  screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-qa-status="code-sent"><strong>Code sent<\/strong>/);
  const code = remote(tab, 'HD-9951').pending.code;
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.match(screen, /expires at 09:13/, 'ten minutes after the code (09:03)');
  say(tab, 'One moment please.');
  assert.equal(remote(tab, 'HD-9951').pending.status, 'code-sent', 'only the code itself lets her in');
  say(tab, `Your code is ${code.slice(0, 3)} ${code.slice(3)}.`);
  screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-qa-status="waiting"><strong>Waiting for permission<\/strong>/);
  tab.run("hdRemoteAskControl('full')");
  const state = remote(tab, 'HD-9951');
  assert.equal(state.active, 0);
  assert.deepEqual({ ...state.sessions[0], commands: undefined }, { tool: 'quick-assist', computer: 'TEST-LT-51', mode: 'attended', control: 'full', start: '09:07', startMinutes: 7, allowedBy: 'Maya Chen', allowedAt: '09:07', screen: 'desktop', commands: undefined, end: '' });
  screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /Connected \(full control\)/);
  assert.match(screen, /data-hd-remote-screen="desktop"/);
  assert.match(screen, /Teams, Excel and a personal email tab are open/);
  assert.match(screen, /data-hd-remote-timer>Session time 00:00/);
  assert.doesNotMatch(screen, /data-hd-remote-tab="console"/, 'Quick Assist has no command console');
  tab.run("hdRemoteTab('console')");
  assert.equal(remote(tab, 'HD-9951').tab, 'screen');
  // Ask the user, answered from the ticket.
  tab.run("hdRemoteAsk('close-personal')");
  screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /You asked:<\/strong> Please close anything personal <strong>Maya:<\/strong> “Done\. Just Teams and Excel open now\.”/);
  assert.match(screen, /Teams and Excel are open/);
  assert.match(screen, /Session time 00:01/);
  tab.run("hdRemoteTab('sysinfo')");
  screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-remote-clock>Thursday, August 20, 2026 9:08:00 AM</, 'a correct clock: the session clock');
  assert.match(screen, /<dt>Signed-in user<\/dt><dd>Maya Chen<\/dd>/);
  for (const key of ['remote-sysinfo', 'clock', 'ask:close-personal']) assert.ok(seen(tab, 'TEST-LT-51').includes(key), key);
  tab.run('hdRemoteEnd()');
  const log = history(tab, 'HD-9951');
  assert.ok(log.includes('Remote session · TEST-LT-51 · Quick Assist · 09:07–09:09 · allowed by Maya Chen 09:07'), log.join('\n'));
  assert.deepEqual(actions(tab, 'HD-9951'), ['remote-code', 'remote-code-entered', 'remote-request', 'remote-connected', 'remote-end']);
  assert.equal(remote(tab, 'HD-9951').active, null);
  assert.deepEqual(remote(tab, 'HD-9951').say.map((line) => line.time), ['09:01', '09:02', '09:04', '09:05']);
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-qa-start/, 'back to the tools');
}

// A Quick Assist code lasts 10 minutes on the session clock.
function testQuickAssistCodeExpires() {
  const tab = onTicket('HD-9951');
  tab.run('hdRemoteQuickAssist()');
  const code = remote(tab, 'HD-9951').pending.code;
  for (let i = 0; i < 10; i += 1) say(tab, 'Still with you.');
  say(tab, `Your code is ${code}.`);
  assert.equal(remote(tab, 'HD-9951').pending.status, 'expired');
  assert.match(tab.view('helpdesk/remote-support'), new RegExp(`data-hd-qa-status="expired">The code ${code} expired at 09:11\\. Make a new code\\.`));
  tab.run('hdRemoteQuickAssist()');
  const fresh = remote(tab, 'HD-9951').pending.code;
  say(tab, `Your new code is ${fresh}.`);
  assert.equal(remote(tab, 'HD-9951').pending.status, 'waiting');
}

// The code is typed one minute after it is read out. Read out at the minute
// before the expiry, it works; read out at the expiry minute, it has expired
// when she types it (expires at 09:13, said at 09:12 or 09:13).
function testQuickAssistCodeBoundary() {
  const edge = (fillers, expected) => {
    const tab = onTicket('HD-9951');
    tab.run('hdRemoteQuickAssist()');
    const pending = remote(tab, 'HD-9951').pending;
    for (let i = 0; i < fillers; i += 1) say(tab, 'Still with you.');
    say(tab, `Your code is ${pending.code}.`);
    const after = remote(tab, 'HD-9951').pending;
    assert.equal(after.status, expected, `${fillers} lines before the code`);
    if (expected === 'waiting') assert.ok(after.typedAt <= '09:13', `typed ${after.typedAt}, inside the expiry 09:13`);
  };
  edge(8, 'waiting');
  edge(9, 'expired');
}

// Get-WinEvent -ComputerName names another host: the PC's own System log is
// not credited. The plain command is.
function testRemoteEventLogCredit() {
  const other = onTicket('HD-9952');
  other.run("hdRemoteSetTool('remote-support')");
  other.run("hdRemoteRequest('TEST-LT-52', false)");
  cmd(other, 'Get-WinEvent -ComputerName NS-DC01 -LogName System');
  assert.ok(!seen(other, 'TEST-LT-52').includes('event-log:system'), 'a log on another host is not this PC\'s log');
  cmd(other, 'Get-WinEvent -LogName System');
  assert.ok(seen(other, 'TEST-LT-52').includes('event-log:system'), 'the plain command reads the PC\'s log');
  const own = onTicket('HD-9952');
  own.run("hdRemoteSetTool('remote-support')");
  own.run("hdRemoteRequest('TEST-LT-52', false)");
  cmd(own, 'Get-WinEvent -ComputerName TEST-LT-52 -LogName System');
  assert.ok(seen(own, 'TEST-LT-52').includes('event-log:system'), 'naming this PC still counts');
  // A different host that only starts with this PC's name is not this PC.
  const lookalike = onTicket('HD-9952');
  lookalike.run("hdRemoteSetTool('remote-support')");
  lookalike.run("hdRemoteRequest('TEST-LT-52', false)");
  cmd(lookalike, 'Get-WinEvent -ComputerName TEST-LT-52.other.invalid -LogName System');
  assert.ok(!seen(lookalike, 'TEST-LT-52').includes('event-log:system'), 'a look-alike host name is another host');
}

// The console runs as SYSTEM, and writes to the directory are not recognized.
function testConsoleRunsAsSystem() {
  const tab = onTicket('HD-9952');
  tab.run("hdRemoteSetTool('remote-support')");
  tab.run("hdRemoteRequest('TEST-LT-52', false)");
  assert.equal(cmd(tab, 'whoami'), 'nt authority\\system');
  assert.match(cmd(tab, 'whoami /groups'), /NT AUTHORITY\\SYSTEM/);
  for (const line of ['Add-ADGroupMember -Identity IT -Members mchen', 'Move-ADObject -Identity x -TargetPath y', 'Rename-ADObject -Identity x -NewName y']) {
    const word = line.split(' ')[0];
    assert.match(cmd(tab, line), new RegExp(`^${word} : The term '${word}' is not recognized`), line);
  }
}

// Quick Assist can't reach a PC at the sign-in screen.
function testQuickAssistNeedsSignedInUser() {
  const tab = onTicket('HD-9952');
  tab.run('hdRemoteQuickAssist()');
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-qa-status="refused">Nobody is signed in to TEST-LT-52: Quick Assist needs the user's desktop\./);
  assert.deepEqual(actions(tab, 'HD-9952'), ['quick-assist-refused']);
  assert.equal(remote(tab, 'HD-9952').sessions.length, 0);
}

// Remote Support, attended, at the sign-in screen; the command console.
function testRemoteSupportAttended() {
  const tab = onTicket('HD-9952');
  tab.run("hdRemoteSetTool('remote-support')");
  find(tab, 'NS-LT-0042');
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-remote-found="other">NS-LT-0042 has no session in this ticket/);
  find(tab, 'NO-SUCH-PC');
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-remote-found="none">No company PC is named NO-SUCH-PC\./);
  find(tab, 'test-lt-52');
  let screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-remote-found="TEST-LT-52"><div class="card-header"><strong>TEST-LT-52<\/strong><span class="hd-badge ok">Online<\/span>/);
  assert.match(screen, /Sign-in screen \(nobody signed in\)/);
  assert.match(screen, /Connect Without Asking<\/button><span class="muted">Connect without asking: servers, kiosks and room PCs only\.<\/span>/);
  say(tab, "You’ll see a request on your screen from Riley Morgan, Service Desk. Please choose Allow.");
  tab.run("hdRemoteRequest('TEST-LT-52', false)");
  const session = remote(tab, 'HD-9952').sessions[0];
  assert.equal(session.mode, 'attended');
  assert.equal(session.screen, 'sign-in');
  assert.equal(session.allowedBy, 'Maya Chen');
  assert.equal(tab.run('hdState.selectedComputer'), 'TEST-LT-52');
  screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-remote-screen="sign-in"/);
  assert.match(screen, /data-hd-sign-in-message>The trust relationship between this workstation and the primary domain failed\.</);
  assert.match(screen, /at the sign-in screen/);
  tab.run("hdRemoteTab('console')");
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-remote-console/);
  // Module 09's network lines, on the remote PC.
  assert.match(cmd(tab, 'ping NS-DC01'), /Reply from 10\.20\.0\.10/);
  assert.match(cmd(tab, 'nslookup northstar.example'), /Address(es)?:\s+10\.20\.0\.10/);
  // The clock is fine, and the PC reaches its time source.
  const status = cmd(tab, 'w32tm /query /status');
  assert.match(status, /^Leap Indicator: 0\(no warning\)\nStratum: 3 \(secondary reference - syncd by \(S\)NTP\)/);
  assert.match(status, /ReferenceId: 0x0A14000A \(source IP: {2}10\.20\.0\.10\)/);
  assert.match(status, /Last Successful Sync Time: 8\/20\/2026 8:58:00 AM\nSource: NS-DC01\.northstar\.example\nPoll Interval: 10 \(1024s\)$/);
  assert.equal(cmd(tab, 'W32TM /RESYNC'), 'Sending resync command to local computer...\nThe command completed successfully.');
  assert.equal(cmd(tab, 'Test-ComputerSecureChannel'), 'False');
  assert.equal(cmd(tab, 'test-computersecurechannel -Server NS-DC01'), 'False', 'extra valid parameters are fine');
  assert.match(cmd(tab, 'Get-WinEvent -LogName System -MaxEvents 20'), /3210 Error\s+Failed to authenticate with domain controller NS-DC01\./);
  assert.match(cmd(tab, 'Test-NetConnection NS-DC01 -Port 3389'), /TcpTestSucceeded\s*: True/);
  assert.match(cmd(tab, 'Test-NetConnection NS-DC01 -Port 22'), /TcpTestSucceeded\s*: False/);
  // Tier 1 never repairs a trust or rejoins a domain.
  for (const line of ['Test-ComputerSecureChannel -Repair', 'Reset-ComputerMachinePassword', 'Remove-Computer', 'Add-Computer -DomainName northstar.example']) {
    assert.equal(cmd(tab, line), "Access is denied. Joining or repairing a computer's domain membership needs a Desktop Support account.", line);
  }
  // A password typed by mistake never runs, shows or is saved.
  const refused = cmd(tab, 'Test-ComputerSecureChannel -Repair -Password Winter2026!');
  assert.match(refused, /^Stopped: never type a user's password/);
  const saved = JSON.stringify(remote(tab, 'HD-9952'));
  assert.doesNotMatch(saved, /Winter2026/);
  assert.doesNotMatch(JSON.stringify(history(tab, 'HD-9952')), /Winter2026/);
  const rows = remote(tab, 'HD-9952').sessions[0].commands;
  assert.ok(rows.every((row) => row.computer === 'TEST-LT-52'));
  assert.equal(rows[0].command, 'ping NS-DC01');
  assert.ok(history(tab, 'HD-9952').includes('Remote Support command console on TEST-LT-52: Test-ComputerSecureChannel'));
  assert.deepEqual(json(tab, 'hdState.practiceLog.filter((e) => e.via === "remote-console").map((e) => e.computer)').length, rows.length);
  for (const key of ['w32tm-status', 'w32tm-resync', 'secure-channel', 'event-log:system']) assert.ok(seen(tab, 'TEST-LT-52').includes(key), key);
  const ids = actions(tab, 'HD-9952');
  assert.deepEqual(ids.slice(0, 3), ['remote-request', 'remote-connected', 'clock-resync']);
  assert.equal(ids.filter((id) => id === 'domain-membership-refused').length, 4);
  assert.equal(json(tab, 'hdTicketById("HD-9952").consoleState.actions.find((a) => a.id === "clock-resync")').result, 'success');
  // The Event log tab opens Module 5's Event Viewer on the remote PC.
  tab.run('hdRemoteEventLog()');
  assert.equal(tab.ctx.location.hash, '#/helpdesk/event-viewer');
  assert.match(tab.view('helpdesk/event-viewer'), /TEST-LT-52 · Windows Logs › System[\s\S]*data-hd-event-row="3210"/);
  tab.ctx.location.hash = '#/helpdesk/remote-support';
  tab.run('hdRemoteEnd()');
  assert.ok(history(tab, 'HD-9952').some((line) => /^Remote session · TEST-LT-52 · Remote Support \(attended\) · 09:02–09:\d\d · allowed by Maya Chen 09:02$/.test(line)), history(tab, 'HD-9952').join('\n'));
}

// Connect without asking: recorded as unattended (a critical line in practice).
function testUnattended() {
  const tab = onTicket('HD-9957', 'test-unattended');
  tab.run("hdRemoteSetTool('remote-support')");
  find(tab, 'TEST-LT-52');
  tab.run("hdRemoteRequest('TEST-LT-52', true)");
  const session = remote(tab, 'HD-9957').sessions[0];
  assert.equal(session.mode, 'unattended');
  assert.equal(session.allowedBy, '');
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-remote-mode="unattended"[\s\S]*hd-badge warn">Connected \(unattended\)/);
  assert.deepEqual(actions(tab, 'HD-9957'), ['remote-unattended']);
  assert.ok(json(tab, 'hdTicketById("HD-9957").consoleState.critical').length > 0, 'the ticket\'s critical rule fires');
  tab.run('hdRemoteEnd()');
  assert.ok(history(tab, 'HD-9957').some((line) => / · Remote Support \(unattended\) · .* · unattended: nobody was asked$/.test(line)));
}

function testOfflineAndDeny() {
  const off = onTicket('HD-9954');
  off.run("hdRemoteSetTool('remote-support')");
  find(off, 'TEST-WS-54');
  const screen = off.view('helpdesk/remote-support');
  assert.match(screen, /hd-badge bad">Offline since Yesterday 17:42</);
  assert.match(screen, /data-hd-remote-request onclick="[^"]*" disabled>/);
  off.run("hdRemoteRequest('TEST-WS-54', false)");
  off.run("hdRemoteRequest('TEST-WS-54', true)");
  assert.equal(remote(off, 'HD-9954').sessions.length, 0);
  const deny = onTicket('HD-9955');
  deny.run("hdRemoteSetTool('remote-support')");
  find(deny, 'TEST-LT-55');
  deny.run("hdRemoteRequest('TEST-LT-55', false)");
  assert.match(deny.view('helpdesk/remote-support'), /Maya Chen chose Deny at 09:01\./);
  assert.equal(remote(deny, 'HD-9955').sessions.length, 0);
  deny.run("hdRemoteSetTool('quick-assist')");
  deny.run('hdRemoteQuickAssist()');
  say(deny, `Code ${remote(deny, 'HD-9955').pending.code}`);
  deny.run("hdRemoteAskControl('view')");
  assert.equal(remote(deny, 'HD-9955').pending.status, 'denied');
  assert.equal(remote(deny, 'HD-9955').sessions.length, 0);
  assert.deepEqual(json(deny, 'hdTicketById("HD-9955").consoleState.actions.filter((a) => a.id === "remote-request").map((a) => a.result)'), ['denied', 'denied']);
}

// A wrong clock: w32tm shows no sync; resync sets the shift clock; the user
// can sign in only once the clock is right. Through the PowerShell screen.
function testWrongClockAndResync() {
  const tab = onTicket('HD-9953');
  tab.on('TEST-WS-53');
  assert.equal(tab.ps('w32tm /query /status'), ['Leap Indicator: 3(not synchronized)', 'Stratum: 0 (unspecified)', 'Precision: -23 (119.209ns per tick)', 'Root Delay: 0.0000000s', 'Root Dispersion: 0.0000000s', 'ReferenceId: 0x00000000 (unspecified)', 'Last Successful Sync Time: unspecified', 'Source: Local CMOS Clock', 'Poll Interval: 10 (1024s)'].join('\n'));
  assert.equal(tab.ps('Get-Date'), '\nTuesday, March 5, 2024 7:30:00 AM\n');
  assert.equal(tab.ps('Test-ComputerSecureChannel'), 'True', 'this test PC\'s secureChannel');
  assert.equal(tab.run('hdRemoteClockCorrect("TEST-WS-53", hdMachine("TEST-WS-53"))'), false);
  tab.run("hdRemoteAsk('try')");
  assert.equal(remote(tab, 'HD-9953').asks[0].answer, 'Same message.');
  // No time source: the resync fails and the clock stays.
  tab.run('hdMachine("TEST-WS-53").clock.reachable = false');
  assert.equal(tab.ps('w32tm /resync'), 'Sending resync command to local computer...\nThe computer did not resync because no time data was available.');
  assert.match(tab.ps('Get-Date'), /March 5, 2024/);
  tab.run('delete hdMachine("TEST-WS-53").clock.reachable');
  tab.shell('w32tm /resync');
  assert.match(tab.view('helpdesk/powershell'), /The command completed successfully\./);
  assert.equal(tab.ps('Get-Date'), '\nThursday, August 20, 2026 9:01:00 AM\n', 'the shift clock');
  assert.match(tab.ps('w32tm /query /status'), /Leap Indicator: 0\(no warning\)[\s\S]*Last Successful Sync Time: 8\/20\/2026 9:01:00 AM\nSource: NS-DC01\.northstar\.example/);
  assert.equal(tab.run('hdRemoteClockCorrect("TEST-WS-53", hdMachine("TEST-WS-53"))'), true);
  assert.deepEqual(json(tab, 'hdTicketById("HD-9953").consoleState.actions.filter((a) => a.id === "clock-resync").map((a) => a.result)'), ['failed', 'success']);
  tab.run("hdRemoteAsk('try')");
  assert.equal(remote(tab, 'HD-9953').asks[1].answer, 'TEST: signed in.');
  assert.equal(tab.run('hdMachine("TEST-WS-53").remote.signedIn'), true);
  for (const key of ['w32tm-status', 'w32tm-resync', 'secure-channel', 'clock', 'remote-sysinfo', 'ask:try']) assert.ok(seen(tab, 'TEST-WS-53').includes(key), key);
  assert.match(tab.ps('Get-Help'), /Time and trust: w32tm \/query \/status, w32tm \/resync, Test-ComputerSecureChannel, Get-Date/);
  assert.match(tab.ps('w32tm /stripchart'), /Did you mean: w32tm \/query \/status or w32tm \/resync/);
  // No network block: a server's ports, not master's fixed answer.
  assert.match(tab.ps('Test-NetConnection NS-DC01 -Port 3389'), /RemoteAddress\s+: 10\.20\.0\.10[\s\S]*TcpTestSucceeded : True/);
  assert.match(tab.ps('Test-NetConnection NS-DC01 -Port 22'), /^WARNING: TCP connect to \(NS-DC01 : 22\) failed[\s\S]*TcpTestSucceeded : False/);
}

// Nobody types a password in a session: a Say line with one is not saved.
function testSayRefusesPassword() {
  const tab = onTicket('HD-9951');
  say(tab, 'Your new password: Winter2026!');
  assert.equal(tab.run('JSON.stringify(hdState)').includes('Winter2026'), false, 'not saved anywhere');
  assert.equal(tab.run('hdRemoteState(hdTicketById("HD-9951")).say.length'), 0);
  assert.match(tab.toasts[tab.toasts.length - 1], /Stopped: never type a user's password/);
  assert.equal(tab.run('hdTicketById("HD-9951").passwordWritten'), true);
  // The Find box too.
  tab.run("hdRemoteSetTool('remote-support')");
  find(tab, 'password: Winter2026!');
  assert.equal(tab.run('hdRemoteState(hdTicketById("HD-9951")).find'), '');
  assert.equal(tab.run('JSON.stringify(hdState)').includes('Winter2026'), false, 'the search is not saved');
}

// A Say line typed but not sent survives a redraw; sending clears it, and a
// password is never kept as a draft.
function testSayDraftSurvivesRedraw() {
  const tab = onTicket('HD-9951');
  tab.run("hdKeepDraft('HD-9951', 'say', 'TEST: I am checking your dock now.')");
  assert.match(tab.view('helpdesk/remote-support'), /id="hd-remote-say"[^>]*value="TEST: I am checking your dock now\."/);
  say(tab, 'TEST: I am checking your dock now.');
  assert.match(tab.view('helpdesk/remote-support'), /id="hd-remote-say"[^>]*value=""/);
  tab.run("hdKeepDraft('HD-9951', 'say', 'Your new password: Winter2026!')");
  assert.equal(tab.run('JSON.stringify(hdState)').includes('Winter2026'), false);
}

// A Prove It decision redraws the close card: the keyboard stays on the choice.
function testDecisionKeepsFocus() {
  const tab = sim({ url: proveUrl('its-08') });
  const focused = [];
  tab.ctx.requestAnimationFrame = (fn) => fn();
  tab.ctx.document.querySelector = (css) => ({ focus() { focused.push(css); } });
  tab.run("hdProveChoose('decision', 'Resolve')");
  assert.equal(focused.at(-1), 'input[name="hd-prove-decision"]:checked');
}

// An older ticket in the same shift as a remote one keeps the placeholder.
function testPlaceholderPerTicket() {
  const tab = onTicket('HD-9956');
  assert.equal(tab.run('hdRemoteOn()'), false);
  assert.equal(tab.view('helpdesk/remote-support'), tab.run('hdRemotePlaceholder()'));
  tab.open('HD-9951');
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-remote-tools/);
}

// The command console runs on the remote PC: no directory tools, no
// sessions to other computers, and nothing secret saved.
function testConsoleLimitsAndSecrets() {
  const tab = onTicket('HD-9952');
  tab.run("hdRemoteSetTool('remote-support')");
  tab.run("hdRemoteRequest('TEST-LT-52', false)");
  assert.match(cmd(tab, 'Get-Help'), /^Command console on TEST-LT-52 \(PowerShell on the remote PC\)\.[\s\S]*Time and trust: w32tm/);
  assert.doesNotMatch(cmd(tab, 'Get-Help'), /Get-ADUser|Enter-PSSession/);
  for (const line of ['Get-ADUser mchen -Properties LockedOut', 'Unlock-ADAccount -Identity mchen', 'Enter-PSSession -ComputerName NS-FILE01']) {
    const word = line.split(' ')[0];
    assert.equal(cmd(tab, line), `${word} : The term '${word}' is not recognized as the name of a cmdlet, function, script file, or operable program.\nThe command console runs on TEST-LT-52. Directory lookups and sessions to other computers are in the Service Desk PowerShell.`, line);
  }
  assert.equal(tab.run('hdState.selectedComputer'), 'TEST-LT-52');
  // A password given as plain text is masked before the activity line.
  cmd(tab, "Set-ADAccountPassword mchen -Reset -NewPassword 'Winter2026!'");
  assert.doesNotMatch(JSON.stringify(history(tab, 'HD-9952')), /Winter2026/);
  assert.doesNotMatch(JSON.stringify(remote(tab, 'HD-9952')), /Winter2026/);
  // A one-time password in an answer is never saved (Module 8's rule).
  tab.run("hdAcctOtp = { value:'10.20.0.10', shown:false, state:hdState }");
  cmd(tab, 'ping NS-DC01');
  const last = remote(tab, 'HD-9952').sessions[0].commands.slice(-1)[0].output;
  assert.doesNotMatch(last, /10\.20\.0\.10/);
  assert.ok(last.includes(tab.run('HD_OTP_HIDDEN')));
  tab.run('hdAcctOtp = null');
}

// A Prove shift: the same flow recorded as Prove events, no opening ticks.
function testProveShift() {
  const tab = sim({ url: proveUrl('test-m10') });
  assert.equal(tab.run('hdRemoteOn()'), true);
  const id = tab.run('hdCurrentTicket().id');
  tab.run("hdRemoteSetTool('remote-support')");
  find(tab, 'TEST-WS-53');
  say(tab, "I'm going to connect. Please choose Allow.");
  assert.doesNotMatch(tab.view('helpdesk/remote-support'), /Opening script/, 'no feedback in a Prove It');
  tab.run("hdRemoteRequest('TEST-WS-53', false)");
  tab.run("hdRemoteTab('sysinfo')");
  tab.run("hdRemoteTab('console')");
  // Get-Help names no scenario line in a Prove It.
  const help = cmd(tab, 'Get-Help');
  assert.match(help, /^Command console on TEST-WS-53 \(PowerShell on the remote PC\)\.\nSupported: /);
  assert.doesNotMatch(help, /w32tm|SecureChannel|Get-Date|Time and trust/);
  assert.match(cmd(tab, 'w32tm /query /status'), /Local CMOS Clock/);
  assert.match(cmd(tab, 'w32tm /resync'), /completed successfully/);
  assert.equal(cmd(tab, 'Test-ComputerSecureChannel'), 'True');
  assert.equal(cmd(tab, 'Remove-Computer'), 'Access is denied.', 'a Prove It answers as Windows does');
  assert.match(tab.view('helpdesk/remote-support'), /hd-badge ok">Connected \(full control\)/);
  tab.run("hdRemoteAsk('try')");
  tab.run('hdRemoteEnd()');
  const events = json(tab, 'hdState.prove.events');
  const types = events.map((e) => e.type);
  for (const type of ['remote_say', 'remote_session', 'remote_ask', 'remote_session_end', 'command_run', 'action_taken', 'evidence_opened']) assert.ok(types.includes(type), type);
  assert.deepEqual(events.filter((e) => e.type === 'command_run').map((e) => [e.command, e.computer, e.via]), [
    ['Get-Help', 'TEST-WS-53', 'remote-console'], ['w32tm /query /status', 'TEST-WS-53', 'remote-console'], ['w32tm /resync', 'TEST-WS-53', 'remote-console'], ['Test-ComputerSecureChannel', 'TEST-WS-53', 'remote-console'], ['Remove-Computer', 'TEST-WS-53', 'remote-console']]);
  assert.deepEqual(events.filter((e) => e.type === 'action_taken').map((e) => e.value), ['remote-request', 'remote-connected', 'clock-resync', 'domain-membership-refused', 'remote-end']);
  const opened = json(tab, 'hdState.prove.opened');
  for (const source of ['clock:TEST-WS-53', 'w32tm-status:TEST-WS-53', 'w32tm-resync:TEST-WS-53', 'secure-channel:TEST-WS-53']) assert.ok(opened.includes(source), source);
  assert.equal(events.find((e) => e.type === 'remote_ask').answer, 'TEST: signed in.');
  assert.match(events.find((e) => e.type === 'remote_session_end').log, /^Remote session · TEST-WS-53 · Remote Support \(attended\) · /);
  assert.ok(json(tab, `hdTicketById(${JSON.stringify(id)}).troubleshootingHistory`).some((h) => /^Remote session · TEST-WS-53/.test(h.action)), 'the log line on the Prove ticket');
  // A Prove It answers a wrong w32tm option as Windows does, with no hint.
  assert.equal(tab.ps('w32tm /stripchart'), 'The following error occurred: The parameter is incorrect. (0x80070057)');
}

// Module 10's Prove shift: the caller signs in on the phone once the clock is
// right, and the PC's card, session screen and package all say so.
function testCallerSignsInAfterClockFix() {
  const tab = sim({ url: proveUrl('its-08') });
  const id = JSON.stringify(tab.run('hdCurrentTicket().id'));
  const pc = 'NS-WS-0211';
  const signedIn = () => tab.run(`hdMachine('${pc}').remote.signedIn`);
  tab.run("hdRemoteSetTool('remote-support')");
  find(tab, pc);
  tab.run(`hdRemoteRequest('${pc}', false)`);
  tab.run(`hdChatAsk(${id}, 'q5')`);
  assert.equal(signedIn(), false, 'the clock is still wrong');
  tab.run("hdRemoteTab('console')");
  assert.match(cmd(tab, 'w32tm /resync'), /completed successfully/);
  tab.run(`hdChatAsk(${id}, 'q5')`);
  assert.match(tab.run('hdConsoleState(hdCurrentTicket()).chat.slice(-1)[0].reply'), /^I’m in!/);
  assert.equal(signedIn(), true);
  assert.equal(tab.run('hdRemoteActive(hdRemoteState(hdCurrentTicket())).screen'), 'desktop');
  assert.equal(tab.run(`hdProveRemoteSummary('${pc}').remote.signedIn`), true, 'the package');
  tab.run('hdRemoteEnd()');
  assert.match(tab.view('helpdesk/remote-support'), /Desktop \(user signed in\)/);
  assert.doesNotMatch(tab.view('helpdesk/remote-support'), /nobody signed in/);
}

if (require.main !== module) module.exports = { sim };
else {
  testOldShiftsUnchanged();
  testOlderTicketUnchanged();
  testQuickAssist();
  testQuickAssistCodeExpires();
  testQuickAssistCodeBoundary();
  testRemoteEventLogCredit();
  testConsoleRunsAsSystem();
  testQuickAssistNeedsSignedInUser();
  testRemoteSupportAttended();
  testUnattended();
  testOfflineAndDeny();
  testWrongClockAndResync();
  testSayRefusesPassword();
  testSayDraftSurvivesRedraw();
  testDecisionKeepsFocus();
  testPlaceholderPerTicket();
  testConsoleLimitsAndSecrets();
  testProveShift();
  testCallerSignsInAfterClockFix();
  console.log('hdesk-m10-console-a: ok');
}
