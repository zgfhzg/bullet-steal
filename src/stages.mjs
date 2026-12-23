export const STAGES = [
  {
    id: 'station', name: '고철 정거장', clearTitle: '정거장 확보', bossName: '청소 로봇', bossHp: 34,
    briefs: ['탄환을 흡수하세요', '흩어진 드론을 처치하세요'],
    waves: [
      [{ x: 108, y: 199, kind: 'spread' }, { x: 252, y: 199, kind: 'pierce' }],
      [{ x: 83, y: 213, kind: 'spread' }, { x: 277, y: 213, kind: 'pierce' }, { x: 180, y: 153, kind: 'spread' }],
      [{ x: 180, y: 176, kind: 'boss' }]
    ],
    belts: [[], [], []]
  },
  {
    id: 'factory', name: '자기장 공장', clearTitle: '공장 확보', bossName: '쌍문 수문장', bossHp: 42,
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

export function stageFor(run) {
  return STAGES[run.stage];
}
