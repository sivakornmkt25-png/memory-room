// Everything the visitor writes is kept in this browser's localStorage.
const KEY = 'memory-room-v1';

const seed = {
  letters: [
    {
      id: 'l1',
      to: 'เธอ',
      from: 'ฉัน',
      title: 'จดหมายฉบับแรก',
      date: '2026-02-14',
      body:
        'ไม่รู้จะเริ่มยังไงดี เลยเริ่มจากคำว่าขอบคุณ\n\nขอบคุณที่ทำให้วันธรรมดากลายเป็นวันที่อยากจำ ขอบคุณที่ฟังเรื่องไร้สาระของฉันได้ทุกครั้ง\n\nห้องนี้ฉันทำไว้เก็บเรื่องของเรา เปิดมาอ่านได้ทุกเมื่อนะ',
    },
    {
      id: 'l2',
      to: 'เธอ',
      from: 'ฉัน',
      title: 'วันที่ฝนตกทั้งวัน',
      date: '2026-07-03',
      body:
        'วันนั้นเราติดฝนอยู่ร้านกาแฟเกือบสามชั่วโมง\nคุยกันจนกาแฟเย็นชืด\n\nถ้าให้เลือกวันไหนก็ได้ย้อนกลับไป ฉันเลือกวันนั้น',
    },
  ],
  memories: [
    { id: 'm1', title: 'วันแรกที่เจอกัน', date: '', text: '', image: null },
    { id: 'm2', title: 'ทริปทะเลครั้งแรก', date: '', text: '', image: null },
    { id: 'm3', title: 'คืนที่นั่งดูดาว', date: '', text: '', image: null },
  ],
  settings: { outfit: '#f4a7b9', ears: true, sound: true, night: false },
  best: { hearts: 0, match: null },
};

export function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (data && Array.isArray(data.letters) && Array.isArray(data.memories)) {
      // fill in anything added in newer versions
      return {
        ...data,
        settings: { ...seed.settings, ...data.settings },
        best: { ...seed.best, ...data.best },
      };
    }
  } catch {
    /* fall through to the seed */
  }
  return structuredClone(seed);
}

// Returns false when the browser refuses (usually storage full because of big photos).
export function save(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
