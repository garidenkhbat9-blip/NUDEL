import type { RunStatus } from '@/location/run-storage-core';

/** Every text shown on the Run screen and the map's start bar. Edit translations here only. */
export const runCopy = {
  chapter: 'NUDEL / ГҮЙЛТ',
  title: 'Гүйлт',
  localBadge: 'ЭНЭ УТСАНД',

  map: {
    activity: 'Гүйлт',
    startLabel: 'Гүйлт эхлүүлэх',
    returnToRun: 'Гүйлт рүү буцах',
  },

  ready: {
    start: 'Эхлэх',
    startShort: 'Эхлэх',
    startHint: 'Гүйлтийн хугацаа, замыг бичиж эхэлнэ',
    note: 'Гүйлт зөвхөн энэ утсанд хадгалагдана. Өөр апп руу шилжихэд ч зам тасрахгүй байлгахын тулд байршлын зөвшөөрлийг «Үргэлж» болгоно уу.',
    waiting: 'Түр хүлээнэ үү…',
    retry: 'Дахин оролдох',
    recentRuns: 'Сүүлийн гүйлтүүд',
  },

  active: {
    recording: 'Бичиж байна',
    gpsGood: 'GPS сайн',
    gpsSearching: 'GPS хайж байна',
    gpsWeak: 'GPS сул байна',
    gpsOff: 'GPS хаалттай',
    stop: 'Дуусгах',
    stopping: 'Дуусгаж байна…',
    stopQuestion: 'Гүйлтийг дуусгах уу?',
    keepRunning: 'Үргэлжлүүлэх',
    pause: 'Түр зогсоох',
    resume: 'Цааш гүйх',
    screenOn: 'Дэлгэцээ асаалттай байлгаарай',
    paused: 'Түр зогссон',
    startedAt: (when: string) => `Эхэлсэн: ${when}`,
    retry: 'GPS дахин холбох',
    retryPermission: 'GPS зөвшөөрөл дахин хүсэх',
  },

  summary: {
    noRoute: 'Энэ гүйлтэд замын цэг бичигдээгүй.',
    territory: (fresh: number, total: number) => `+${fresh} шинэ нутаг · нийт ${total}`,
    back: 'Буцах',
  },

  metrics: {
    duration: 'Хугацаа',
    distance: 'Зай',
    distanceUnit: 'км',
    pace: 'Дундаж хурд',
    paceUnit: '/км',
    points: 'GPS цэг',
  },
} as const;

export const runStatusCopy: Record<RunStatus, string> = {
  active: 'Бичиж байна',
  completed: 'Дууссан',
  interrupted: 'Тасарсан',
};

export function gpsLabel(status: string) {
  if (status === 'ready') return runCopy.active.gpsGood;
  if (status === 'poor-accuracy') return runCopy.active.gpsWeak;
  if (status === 'permission-denied' || status === 'services-disabled') return runCopy.active.gpsOff;
  return runCopy.active.gpsSearching;
}

/** Recording and GPS code reports English errors; these are their translations. */
export const runErrorCopy: Record<string, string> = {
  'Run recording could not be started.': 'Гүйлтийг эхлүүлж чадсангүй.',
  'Saved background run recording is available in the NUDEL mobile app.': 'Гүйлт бичих боломж зөвхөн утасны NUDEL апп-д бий.',
  'Background run recording requires the NUDEL mobile app.': 'Гүйлт бичихэд утасны NUDEL апп хэрэгтэй.',
  'This unfinished run was recovered, but background GPS needs location permission and enabled location services.': 'Дуусаагүй гүйлтийг сэргээлээ. Дэвсгэрт GPS ажиллуулахын тулд байршлыг асааж, зөвшөөрөл өгнө үү.',
  'The active run could not be marked complete. Retry Stop Run.': 'Гүйлтийг дуусгаж чадсангүй. Дахин дуусгана уу.',
  'Saving the finished run took too long. Press Stop again.': 'Гүйлтийг хадгалах хэт удлаа. Бичсэн зам тань алдагдаагүй. «Дуусгах»-ыг дахин дарна уу.',
  'Background GPS did not respond.': 'Дэвсгэрийн GPS хариу өгсөнгүй.',
  'The database did not respond.': 'Хадгалсан мэдээлэл уншигдсангүй.',
  'An unfinished run must be completed before starting another.': 'Дуусаагүй гүйлт байна. Эхлээд түүнийг дуусгана уу.',
  'Background location requires an installed development build.': 'Энэ апп-ын хувилбар дэвсгэрт GPS дэмжихгүй.',
  'Background location permission is not enabled.': 'Байршлыг «Үргэлж» ашиглах зөвшөөрөл алга.',
  'Foreground location permission was denied.': 'Байршлын зөвшөөрөл өгөөгүй тул гүйлт эхэлсэнгүй. Зөвшөөрөл асуух цонх гарахгүй бол утасныхаа Тохиргоо → Апп → Байршил хэсгээс зөвшөөрнө үү.',
  'Foreground location permission is not enabled.': 'Байршлын зөвшөөрөл өгөөгүй байна.',
  'Foreground location permission is denied.': 'Байршлын зөвшөөрөл өгөөгүй байна.',
  'Turn on device location services and try again.': 'Утасныхаа байршлыг асаагаад дахин оролдоно уу.',
  'Turn on device location services.': 'Утасныхаа байршлыг асаана уу.',
  'Location services are disabled.': 'Утасны байршил унтраалттай байна.',
  'No valid device location received.': 'Зөв байршил ирсэнгүй.',
  'Could not get the current location. Waiting for live GPS.': 'Одоогийн байршлыг авч чадсангүй. GPS хүлээж байна.',
  'Could not check location availability. Retry to reconnect.': 'Байршлын төлөвийг шалгаж чадсангүй. GPS-ийг дахин холбоно уу.',
  'Location acquisition timed out. Waiting for a live GPS fix.': 'GPS удаж байна. Задгай газар гараад хүлээнэ үү.',
  'Live location updates failed.': 'GPS тасарлаа.',
  'Could not subscribe to live location. Retry to reconnect.': 'GPS холбогдсонгүй. Дахин холбоно уу.',
  'Could not start foreground location. Retry to reconnect.': 'GPS эхэлсэнгүй. Дахин холбоно уу.',
};

/** Errors that carry a reason: [English before, English after, translation]. */
export const runErrorReasons: readonly (readonly [string, string, string])[] = [
  ['Background GPS is off: ', ' Your run is still recording. Keep NUDEL open with the screen on, or the route will have gaps.', 'Гүйлт бичигдэж байна. Зам тасрахгүйн тулд апп-аа нээлттэй, дэлгэцээ асаалттай байлгана уу.'],
  ['Could not recover saved runs: ', '', 'Хадгалсан гүйлтүүдийг нээж чадсангүй.'],
  ['Could not save this GPS point: ', '', 'GPS цэгийг хадгалж чадсангүй.'],
  ['Could not refresh the saved route: ', '', 'Замыг шинэчилж чадсангүй.'],
  ['Run saved, but background GPS could not be stopped: ', '', 'Гүйлт хадгалагдсан ч дэвсгэрийн GPS унтарсангүй.'],
  ['Could not pause or resume: ', '', 'Түр зогсоолтыг хадгалж чадсангүй. Дахин дарна уу.'],
  ['Could not open the saved run: ', '', 'Гүйлтийг нээж чадсангүй.'],
  ['Run saved, but its territory could not be counted: ', '', 'Гүйлт хадгалагдсан ч эзэмшсэн нутгийг тоолж чадсангүй.'],
];

/** An unknown error keeps its original text, so a real fault can still be reported. */
export function translateRunError(error: string): string {
  if (runErrorCopy[error]) return runErrorCopy[error];
  for (const [before, after, text] of runErrorReasons) {
    if (error.startsWith(before) && error.endsWith(after)) {
      const reason = error.slice(before.length, error.length - after.length);
      return `${text}\n${runErrorCopy[reason] ?? `(${reason})`}`;
    }
  }
  return `Алдаа гарлаа.\n(${error})`;
}
