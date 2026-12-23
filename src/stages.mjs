const earlyStages = [
  {
    id: 'station', theme: 'station', name: '고철 정거장', clearTitle: '정거장 확보', bossName: '청소 로봇', bossHp: 34,
    briefs: ['탄환을 흡수하세요', '흩어진 드론을 처치하세요'],
    waves: [
      [{ x: 108, y: 199, kind: 'spread' }, { x: 252, y: 199, kind: 'pierce' }],
      [{ x: 83, y: 213, kind: 'spread' }, { x: 277, y: 213, kind: 'pierce' }, { x: 180, y: 153, kind: 'spread' }],
      [{ x: 180, y: 176, kind: 'boss' }]
    ],
    belts: [[], [], []]
  },
  {
    id: 'factory', theme: 'factory', guard: true, attack: 'needle', name: '자기장 공장', clearTitle: '공장 확보', bossName: '쌍문 수문장', bossHp: 42,
    briefs: ['화살표 방향으로 컨베이어가 밀어요', '일렬로 몰린 드론에게 관통탄을 되쏘세요'],
    waves: [
      [{ x: 130, y: 188, kind: 'pierce' }, { x: 232, y: 210, kind: 'spread' }],
      [{ x: 180, y: 130, kind: 'pierce' }, { x: 180, y: 185, kind: 'spread' }, { x: 180, y: 240, kind: 'pierce' }],
      [{ x: 180, y: 172, kind: 'boss' }]
    ],
    belts: [
      [{ x: 58, y: 331, width: 244, height: 54, speed: 57 }],
      [{ x: 36, y: 296, width: 288, height: 49, speed: -69 }, { x: 63, y: 392, width: 234, height: 49, speed: 65 }],
      [{ x: 48, y: 323, width: 264, height: 54, speed: -60 }]
    ]
  }
];

const row = (positions) => positions.map(([x, y, symbol]) =>
  ({ x, y, kind: symbol === 'p' ? 'pierce' : 'spread' }));
const belt = (y, speed) => ({ x: 47, y, width: 266, height: 43, speed });

const sectors = [
  { id: 'mirror', name: '거울 위성', bossName: '거울 눈', attack: 'mirror', theme: 'mirror',
    brief: '옆 벽에 닿은 적의 탄이 한 번 튕겨요', first: [[84,172,'p'],[272,220],[175,130]], second: [[67,226],[144,156,'p'],[211,156],[293,226,'p']] },
  { id: 'rift', name: '균열 협곡', bossName: '균열 가오리', attack: 'rift', theme: 'rift',
    brief: '갈라진 주황색 탄은 이동해서 피하세요', first: [[95,181],[180,145,'p'],[265,181]], second: [[73,233,'p'],[140,143],[225,143,'p'],[288,233]] },
  { id: 'vault', name: '탄환 금고', bossName: '금고 관리자', attack: 'vault', theme: 'vault', guard: true,
    brief: '왼쪽에서 확산탄, 오른쪽에서 관통탄이 들어와요', first: [[95,177],[263,177,'p'],[178,235]], second: [[70,255],[117,158],[241,158,'p'],[285,255,'p']] },
  { id: 'freight', name: '역류 화물선', bossName: '화물 견인기', attack: 'needle', theme: 'factory',
    brief: '서로 반대로 움직이는 벨트 위에서 직선 탄을 받아요', first: [[100,224,'p'],[180,150,'p'],[258,224]],
    second: [[180,115,'p'],[180,166],[180,215,'p'],[265,190]], belts: [[],[belt(295,-81),belt(397,72)],[belt(337,74)]] },
  { id: 'garden', name: '위성 온실', bossName: '포자 군락', attack: 'ring', theme: 'garden',
    brief: '보스의 원형 탄막 사이 빈틈을 찾으세요', first: [[110,155],[239,155],[180,246,'p']],
    second: [[75,225],[135,145],[220,145],[286,225],[180,246,'p']] },
  { id: 'prism', name: '프리즘 회랑', bossName: '회랑 파수꾼', attack: 'mirror', theme: 'mirror', guard: true,
    brief: '반사된 관통탄을 모아 닫힌 방패를 뚫으세요', first: [[75,180,'p'],[285,180,'p'],[181,222]],
    second: [[69,264,'p'],[96,165],[180,132,'p'],[254,165],[291,264,'p']] },
  { id: 'orbit', name: '붕괴 궤도', bossName: '궤도 포식자', attack: 'rift', theme: 'rift',
    brief: '양옆의 드론을 먼저 줄여 회피할 공간을 만드세요', first: [[68,229],[119,149,'p'],[239,149],[292,229,'p']],
    second: [[63,274,'p'],[113,188],[180,132,'p'],[246,188],[297,274,'p']] },
  { id: 'forge', name: '용광로 심장', bossName: '용광로 골렘', attack: 'ring', theme: 'factory', guard: true,
    brief: '벨트가 미는 방향과 원형 탄막을 함께 보세요', first: [[100,177],[180,125,'p'],[265,177],[180,230,'p']],
    second: [[88,230,'p'],[117,143],[180,205,'p'],[245,143],[273,230,'p']],
    belts: [[belt(351,70)],[belt(274,86),belt(386,-86)],[belt(322,-83)]] },
  { id: 'storm', name: '쌍둥이 폭풍', bossName: '폭풍 군주', attack: 'storm', theme: 'mirror',
    brief: '부채꼴 탄막과 균열탄이 번갈아 들어와요', first: [[73,237],[127,145,'p'],[233,145,'p'],[288,237]],
    second: [[73,252,'p'],[115,166],[180,125,'p'],[247,166],[288,252]] },
  { id: 'citadel', name: '최후의 요새', bossName: '최후의 관리자', attack: 'vault', theme: 'vault', guard: true,
    brief: '관통탄, 핵 노출, 균열탄 사이에서 마지막 반격을 준비하세요', first: [[70,265],[112,170,'p'],[180,134],[250,170,'p'],[290,265]],
    second: [[71,258,'p'],[113,166],[180,128,'p'],[247,166],[289,258,'p']] }
];

export const STAGES = [...earlyStages, ...sectors.map((spec, index) => ({
  ...spec, clearTitle: spec.name + ' 클리어', bossHp: 45 + index * 3,
  briefs: [spec.brief, '탄막을 받아 드론 편대를 돌파하세요'],
  waves: [row(spec.first), row(spec.second), [{ x: 180, y: 166, kind: 'boss' }]],
  belts: spec.belts ?? [[], [], []]
}))];

const endlessStage = {
  id: 'endless', theme: 'vault', name: '무한 모드', bossName: '생존 감시자',
  attack: 'storm', bossHp: 28, waves: [[]], belts: [[]]
};

export function stageFor(run) {
  return run.survival ? endlessStage : STAGES[run.stage];
}
