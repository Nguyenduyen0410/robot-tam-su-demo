(function (root) {
  const metrics = {
    sleep: { label: 'Giấc ngủ', unit: 'giờ' },
    activity: { label: 'Vận động', unit: 'lượt' },
    glucose: { label: 'Đường huyết', unit: 'mmol/L' },
    spo2: { label: 'SpO₂', unit: '%' },
    weight: { label: 'Cân nặng', unit: 'kg' }
  };
  const activities = ['Đi dạo', 'Thăm hàng xóm', 'Tưới cây', 'Khác', 'Không vận động'];
  const dayMs = 86400000;
  const today = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now);
  const dayAt = (end, offset) => new Date(Date.parse(end) + offset * dayMs).toISOString().slice(0, 10);
  const number = (value, min, max, message) => {
    const n = String(value ?? '').trim() === '' ? NaN : Number(String(value).replace(',', '.'));
    if (!Number.isFinite(n) || n < min || n > max) throw new Error(message);
    return n;
  };
  const clock = value => {
    const parts = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
    if (!parts) throw new Error('Vui lòng kiểm tra giờ ngủ và giờ thức.');
    return Number(parts[1]) * 60 + Number(parts[2]);
  };

  function create(metric, input, id, end = today()) {
    const day = input.day;
    const time = Date.parse(day);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(time) ||
        new Date(time).toISOString().slice(0, 10) !== day || day > end) {
      throw new Error('Nhập ngày ghi nhận hợp lệ và không ở tương lai.');
    }
    if (!Object.hasOwn(metrics, metric)) throw new Error('Chỉ số không hợp lệ.');
    const note = (input.note || '').trim();
    const record = { id, metric, day, recordedBy: 'Người thân', note, unit: metrics[metric].unit };

    if (metric === 'sleep') {
      const { start, wake, previousDay, duration } = input;
      let minutes = null;
      if (input.sleepMode === 'clock' && start && wake) {
        const diff = clock(wake) - clock(start) + (previousDay ? 1440 : 0);
        if (diff <= 0 || diff > 1440) throw new Error('Kiểm tra giờ thức và lựa chọn ngủ từ hôm trước.');
        minutes = diff;
      } else if (input.sleepMode === 'duration') {
        const val = number(duration, 0.5, 1440, 'Nhập thời lượng hợp lệ (từ 0.5 đến 24 giờ).');
        minutes = val > 24 ? Math.round(val) : Math.round(val * 60);
      } else if (!note) {
        throw new Error('Nếu thiếu giờ, hãy ghi lại điều Ngoại kể trong phần ghi chú.');
      }
      return { ...record, source: 'Ngoại kể khi người thân hỏi thăm', value: minutes === null ? null : minutes / 60,
        start: input.sleepMode === 'clock' ? start : '', wake: input.sleepMode === 'clock' ? wake : '',
        previousDay, sleepMode: input.sleepMode, duration };
    }

    if (metric === 'activity') {
      const activity = input.activity;
      if (!activities.includes(activity) || (activity === 'Khác' && !note)) {
        throw new Error('Chọn hoạt động hoặc mô tả hoạt động khác trong ghi chú.');
      }
      const none = activity === 'Không vận động';
      const minutes = none || input.duration === '' ? null :
        number(input.duration, 1, 1440, 'Số phút vận động phải từ 1 đến 1.440.');
      return { ...record, source: 'Ngoại kể khi người thân hỏi thăm', activity, minutes, value: none ? 0 : 1 };
    }

    const source = (input.source || '').trim();
    if (!source) throw new Error('Nhập tên thiết bị, bác sĩ hoặc cơ sở cung cấp kết quả.');
    if (!input.measuredTime) throw new Error('Nhập giờ đo theo kết quả được cung cấp.');
    clock(input.measuredTime);
    if (!['fasting', 'after_meal', 'unknown'].includes(input.context)) throw new Error('Bối cảnh đo không hợp lệ.');
    const unit = metric === 'glucose' && input.unit === 'mg/dL' ? 'mg/dL' : record.unit;
    return { ...record, unit, source, measuredTime: input.measuredTime, context: input.context,
      value: number(input.value, metric === 'spo2' ? 0 : 0.01, metric === 'spo2' ? 100 : Number.MAX_SAFE_INTEGER,
        'Nhập giá trị đo hợp lệ theo đơn vị đã chọn.') };
  }

  function save(records, entry) {
    const others = records.filter(r => r.id !== entry.id);
    const same = r => r.day === entry.day && r.metric === entry.metric;
    if (entry.metric === 'sleep' && others.some(same)) throw new Error('Ngày này đã có giấc ngủ. Hãy chỉnh bản ghi đã lưu.');
    if (entry.metric === 'activity' && others.some(r => same(r) && (r.value === 0 || entry.value === 0))) {
      throw new Error('Không thể ghi “Không vận động” cùng với hoạt động đã ghi trong ngày.');
    }
    return [...others, entry];
  }

  function summarize(records, metric, end, days, unit, context) {
    const begin = dayAt(end, 1 - days);
    const selected = records.filter(r => r.metric === metric && r.day >= begin && r.day <= end &&
      (metric !== 'glucose' || (r.unit === unit && (context === 'all' || r.context === context))));
    const points = [];
    for (let i = 0; i < days; i++) {
      const day = dayAt(begin, i);
      const measured = selected.filter(r => r.day === day && r.value !== null);
      if (metric === 'activity' && measured.length) {
        points.push({ day, value: measured.reduce((n, r) => n + r.value, 0) });
      } else {
        points.push(...measured.map(r => ({ day, value: r.value, time: r.measuredTime })));
      }
    }
    points.sort((a, b) => a.day.localeCompare(b.day) || (a.time || '').localeCompare(b.time || ''));
    const values = points.map(p => p.value);
    return {
      begin, selected, points, coverage: new Set(points.map(p => p.day)).size,
      latest: values.at(-1) ?? null,
      mean: values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : null,
      spread: values.length >= 2 ? Math.max(...values) - Math.min(...values) : null
    };
  }

  function summarizeVitals(readings) {
    const daily = new Map();
    for (const row of readings) {
      const date = new Date(row.timestamp);
      if (!Number.isFinite(date.getTime())) continue;
      const day = today(date);
      const bucket = daily.get(day) || { systolic: [], diastolic: [], pulse: [] };
      const values = { systolic: row.systolic, diastolic: row.diastolic, pulse: row.heart_rate ?? row.heartRate };
      for (const [key, value] of Object.entries(values)) {
        if (value != null && String(value).trim() !== '' && Number.isFinite(Number(value)) && Number(value) > 0) {
          bucket[key].push(Number(value));
        }
      }
      daily.set(day, bucket);
    }
    return [...daily.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, bucket]) => ({
      day,
      ...Object.fromEntries(Object.entries(bucket).map(([key, values]) =>
        [key, values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : null]))
    })).filter(row => Object.keys(row).some(key => key !== 'day' && row[key] !== null));
  }

  function examples(end, presetDays = 7) {
    const pushAll = (list, items) => {
      for (const [offset, metric, payload] of items) {
        const day = dayAt(end, -offset);
        const shared = {
          day,
          note: payload.note || 'Dữ liệu giả lập kịch bản demo',
          duration: '',
          measuredTime: payload.measuredTime || '08:00',
          source: payload.source || 'Phiếu kết quả giả lập',
          context: payload.context || 'fasting'
        };
        list.push(create(metric, { ...shared, ...payload }, `sample-${presetDays}d-${metric}-${day}-${offset}`, end));
      }
    };

    const records = [];
    // Kịch bản 7 ngày (1 tuần): Nền sinh hoạt & chỉ số ổn định, 1 ngày để trống (ngày thiếu ≠ 0)
    if (presetDays === 7) {
      pushAll(records, [
        [6, 'sleep', { sleepMode: 'clock', start: '22:15', wake: '05:45', previousDay: true, note: 'Ngủ sâu giấc, sáng dậy tỉnh táo' }],
        [5, 'sleep', { sleepMode: 'clock', start: '22:00', wake: '05:45', previousDay: true, note: 'Ngủ đều giấc' }],
        [4, 'sleep', { sleepMode: 'clock', start: '22:30', wake: '05:45', previousDay: true, note: 'Ngủ ổn định' }],
        [2, 'sleep', { sleepMode: 'clock', start: '22:00', wake: '05:30', previousDay: true, note: 'Ngủ ngon sau khi đi dạo chiều' }],
        [1, 'sleep', { sleepMode: 'clock', start: '22:15', wake: '05:45', previousDay: true, note: 'Không thức giấc giữa đêm' }],
        [0, 'sleep', { sleepMode: 'clock', start: '22:00', wake: '05:30', previousDay: true, note: 'Sức khỏe buổi sáng tốt' }],
        [6, 'activity', { activity: 'Đi dạo', duration: 30, note: 'Đi dạo công viên gần nhà' }],
        [5, 'activity', { activity: 'Tưới cây', duration: 25, note: 'Tưới cây trước sân buổi sáng' }],
        [4, 'activity', { activity: 'Đi dạo', duration: 30, note: 'Đi bộ nhẹ cùng hàng xóm' }],
        [2, 'activity', { activity: 'Thăm hàng xóm', duration: 35, note: 'Nói chuyện vui vẻ' }],
        [1, 'activity', { activity: 'Đi dạo', duration: 30, note: 'Đi dạo buổi chiều' }],
        [0, 'activity', { activity: 'Tưới cây', duration: 25, note: 'Sinh hoạt đều đặn' }],
        [5, 'weight', { value: 54.2, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Cân buổi sáng trước ăn' }],
        [2, 'weight', { value: 54.1, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Cân nặng giữ ổn định' }],
        [0, 'weight', { value: 54.0, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Ổn định so với đầu tuần' }],
        [4, 'glucose', { value: 5.4, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Đường huyết lúc đói ổn định' }],
        [1, 'glucose', { value: 5.5, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Trong mức tham chiếu ổn định' }],
        [4, 'spo2', { value: 98, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'SpO₂ tốt, nhịp thở đều' }],
        [1, 'spo2', { value: 98, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Duy trì ổn định' }],
      ]);
      return records;
    }

    // Dữ liệu nền tuần ổn định đầu kỳ (dùng cho 14, 21, 30 ngày)
    const d14 = [
      // Tuần 1 (-13..-7): Ổn định
      [13, 'sleep', { sleepMode: 'clock', start: '22:00', wake: '05:45', previousDay: true, note: 'Ngủ ngon, đủ giấc' }],
      [12, 'sleep', { sleepMode: 'clock', start: '22:15', wake: '05:45', previousDay: true, note: 'Ngủ đều' }],
      [10, 'sleep', { sleepMode: 'clock', start: '22:00', wake: '06:00', previousDay: true, note: 'Ngủ sâu 8 giờ' }],
      [9, 'sleep', { sleepMode: 'clock', start: '22:30', wake: '06:00', previousDay: true, note: 'Sáng dậy thoải mái' }],
      [7, 'sleep', { sleepMode: 'clock', start: '22:15', wake: '05:45', previousDay: true, note: 'Tuần 1 ổn định' }],
      [13, 'activity', { activity: 'Đi dạo', duration: 30, note: 'Đi dạo buổi sáng' }],
      [12, 'activity', { activity: 'Tưới cây', duration: 25, note: 'Chăm cây ngoài sân' }],
      [10, 'activity', { activity: 'Đi dạo', duration: 30, note: 'Vận động đều' }],
      [9, 'activity', { activity: 'Thăm hàng xóm', duration: 30, note: 'Tâm trạng vui' }],
      [7, 'activity', { activity: 'Đi dạo', duration: 25, note: 'Đi bộ nhẹ' }],
      [12, 'weight', { value: 54.2, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Đầu tuần 1' }],
      [9, 'weight', { value: 54.0, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Cuối tuần 1 ổn định' }],
      [11, 'glucose', { value: 5.4, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Đường huyết đói ổn định' }],
      [8, 'glucose', { value: 5.5, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Ổn định' }],
      [11, 'spo2', { value: 98, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Mức nền ổn định' }],
      [8, 'spo2', { value: 97, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Ổn định' }],
      // Tuần 2 (-6..0): Bắt đầu có 2 đêm ngủ ít, 1 ngày không vận động, cân nặng giảm nhẹ, đường huyết tăng nhẹ
      [6, 'sleep', { sleepMode: 'clock', start: '23:00', wake: '05:30', previousDay: true, note: 'Hơi trằn trọc lúc đầu đêm' }],
      [5, 'sleep', { sleepMode: 'clock', start: '00:30', wake: '05:30', previousDay: false, note: 'Khó ngủ, ngủ chỉ 5 giờ' }],
      [3, 'sleep', { sleepMode: 'clock', start: '00:15', wake: '05:30', previousDay: false, note: 'Thức giấc sớm, người hơi mệt' }],
      [2, 'sleep', { sleepMode: 'clock', start: '22:30', wake: '05:30', previousDay: true, note: 'Ngủ lại được 7 giờ' }],
      [0, 'sleep', { sleepMode: 'clock', start: '23:30', wake: '05:30', previousDay: true, note: 'Ngủ 6 giờ' }],
      [6, 'activity', { activity: 'Đi dạo', duration: 20, note: 'Đi ngắn hơn thường ngày' }],
      [5, 'activity', { activity: 'Không vận động', note: 'Ngoại mệt do đêm qua ngủ ít, ở trong nhà' }],
      [3, 'activity', { activity: 'Tưới cây', duration: 10, note: 'Vận động nhẹ 10 phút' }],
      [2, 'activity', { activity: 'Đi dạo', duration: 20, note: 'Đi dạo chậm quanh nhà' }],
      [0, 'activity', { activity: 'Đi dạo', duration: 15, note: 'Vận động ít hơn tuần trước' }],
      [5, 'weight', { value: 53.6, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Ăn ít hơn tuần trước' }],
      [2, 'weight', { value: 53.3, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Giảm nhẹ so với tuần 1' }],
      [0, 'weight', { value: 53.1, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Giảm 1,1 kg trong 2 tuần' }],
      [4, 'glucose', { value: 6.4, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Cao hơn tuần 1, cần theo dõi bữa ăn' }],
      [1, 'glucose', { value: 6.9, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Tiếp tục nhích lên gần ngưỡng 7,0' }],
      [4, 'spo2', { value: 96, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Giảm nhẹ so với tuần trước' }],
      [1, 'spo2', { value: 95, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Chạm biên dưới 95%, cần theo dõi thêm' }],
    ];
    if (presetDays === 14) {
      pushAll(records, d14);
      return records;
    }

    // Kịch bản 21 ngày (3 tuần): Tuần 1 ổn định → Tuần 2 dao động nhẹ → Tuần 3 mất ngủ 3 đêm, 2 ngày không vận động, cân nặng giảm liên tiếp, đường huyết >7.8 & SpO2 <94%
    const d21 = [
      // Tuần 1 (-20..-14): Ổn định
      [20, 'sleep', { sleepMode: 'clock', start: '22:00', wake: '05:45', previousDay: true, note: 'Tuần 1 ngủ rất đều' }],
      [18, 'sleep', { sleepMode: 'clock', start: '22:00', wake: '06:00', previousDay: true, note: 'Ngủ sâu 8 giờ' }],
      [16, 'sleep', { sleepMode: 'clock', start: '22:15', wake: '05:45', previousDay: true, note: 'Sức khỏe ổn' }],
      [14, 'sleep', { sleepMode: 'clock', start: '22:15', wake: '05:45', previousDay: true, note: 'Ngủ tốt' }],
      [20, 'activity', { activity: 'Đi dạo', duration: 30, note: 'Đi dạo sáng' }],
      [18, 'activity', { activity: 'Tưới cây', duration: 25, note: 'Tưới cây đều' }],
      [16, 'activity', { activity: 'Đi dạo', duration: 30, note: 'Đi bộ quanh xóm' }],
      [14, 'activity', { activity: 'Thăm hàng xóm', duration: 30, note: 'Vui vẻ' }],
      [19, 'weight', { value: 54.2, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Mức cân nền tuần 1' }],
      [16, 'weight', { value: 54.0, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Ổn định' }],
      [18, 'glucose', { value: 5.3, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Ổn định' }],
      [15, 'glucose', { value: 5.5, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Ổn định' }],
      [18, 'spo2', { value: 98, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Bình thường' }],
      [15, 'spo2', { value: 98, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Bình thường' }],
      // Tuần 2 (-13..-7): Bắt đầu giảm ngủ nhẹ & giảm cân
      [12, 'sleep', { sleepMode: 'clock', start: '22:45', wake: '05:45', previousDay: true, note: 'Ngủ 7 giờ' }],
      [10, 'sleep', { sleepMode: 'clock', start: '23:30', wake: '05:30', previousDay: true, note: 'Bắt đầu khó ngủ' }],
      [8, 'sleep', { sleepMode: 'clock', start: '23:00', wake: '05:30', previousDay: true, note: 'Ngủ 6,5 giờ' }],
      [12, 'activity', { activity: 'Đi dạo', duration: 25, note: 'Đi dạo nhẹ' }],
      [10, 'activity', { activity: 'Tưới cây', duration: 15, note: 'Vận động ít hơn' }],
      [8, 'activity', { activity: 'Đi dạo', duration: 20, note: 'Đi chậm' }],
      [12, 'weight', { value: 53.5, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Giảm 0,5 kg so với tuần 1' }],
      [9, 'weight', { value: 53.1, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Ngoại ăn kém hơn' }],
      [11, 'glucose', { value: 6.0, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Tăng nhẹ so với tuần 1' }],
      [8, 'glucose', { value: 6.3, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Cần theo dõi thêm' }],
      [11, 'spo2', { value: 97, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Ổn định' }],
      [8, 'spo2', { value: 96, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Giảm nhẹ' }],
      // Tuần 3 (-6..0): Biến động rõ rệt — 3 đêm mất ngủ, 2 ngày không vận động, đường huyết cao & SpO2 thấp
      [6, 'sleep', { sleepMode: 'clock', start: '00:30', wake: '05:30', previousDay: false, note: 'Mất ngủ, trằn trọc cả đêm (5 giờ)' }],
      [4, 'sleep', { sleepMode: 'clock', start: '01:00', wake: '05:30', previousDay: false, note: 'Mất ngủ nặng, chỉ ngủ 4,5 giờ' }],
      [2, 'sleep', { sleepMode: 'clock', start: '00:45', wake: '05:30', previousDay: false, note: 'Ngủ 4,75 giờ, sáng thấy mệt' }],
      [0, 'sleep', { sleepMode: 'clock', start: '23:00', wake: '05:30', previousDay: true, note: 'Ngủ lại được 6,5 giờ' }],
      [6, 'activity', { activity: 'Không vận động', note: 'Mệt sau đêm mất ngủ, chỉ nghỉ tại phòng' }],
      [4, 'activity', { activity: 'Không vận động', note: 'Không đi dạo, than mỏi người' }],
      [2, 'activity', { activity: 'Đi dạo', duration: 10, note: 'Đi lại nhẹ trong nhà 10 phút' }],
      [0, 'activity', { activity: 'Tưới cây', duration: 15, note: 'Ra sân hít thở ngắn' }],
      [5, 'weight', { value: 52.6, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Tiếp tục giảm cân' }],
      [2, 'weight', { value: 52.2, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Giảm liên tiếp 3 tuần' }],
      [0, 'weight', { value: 51.9, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Giảm tổng 2,3 kg trong 3 tuần' }],
      [4, 'glucose', { value: 7.8, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Cao hơn mức nền thường ngày, cần lưu ý chế độ ăn' }],
      [1, 'glucose', { value: 8.4, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Duy trì trên 8,0 mmol/L — bác sĩ tư khuyên theo dõi sát' }],
      [4, 'spo2', { value: 93, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Dưới 95%, Ngoại hơi mệt khi đi lại' }],
      [1, 'spo2', { value: 92, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Thấp hơn mức nền ổn định, cần sớm khám bác sĩ' }],
    ];
    if (presetDays === 21) {
      pushAll(records, d21);
      return records;
    }

    // Kịch bản 30 ngày (1 tháng đầy đủ): 4 tuần tiến triển rõ rệt từ ổn định → mất ngủ & giảm cân liên tiếp → đường huyết/SpO2 bất thường kéo dài → đề xuất tạo lịch tái khám định kỳ
    const d30 = [
      // Tuần 1 (-29..-22): Mức nền khỏe mạnh, ổn định
      [28, 'sleep', { sleepMode: 'clock', start: '22:00', wake: '06:00', previousDay: true, note: 'Tuần 1 ngủ đủ 8 giờ' }],
      [26, 'sleep', { sleepMode: 'clock', start: '22:15', wake: '05:45', previousDay: true, note: 'Ngủ sâu giấc' }],
      [24, 'sleep', { sleepMode: 'clock', start: '22:00', wake: '05:45', previousDay: true, note: 'Ổn định' }],
      [22, 'sleep', { sleepMode: 'clock', start: '22:00', wake: '06:00', previousDay: true, note: 'Tinh thần vui vẻ' }],
      [28, 'activity', { activity: 'Đi dạo', duration: 35, note: 'Đi dạo công viên' }],
      [26, 'activity', { activity: 'Tưới cây', duration: 25, note: 'Vận động đều đặn' }],
      [24, 'activity', { activity: 'Đi dạo', duration: 30, note: 'Đi dạo chiều' }],
      [22, 'activity', { activity: 'Thăm hàng xóm', duration: 30, note: 'Giao tiếp vui vẻ' }],
      [28, 'weight', { value: 54.4, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Mức cân đầu tháng' }],
      [24, 'weight', { value: 54.2, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Ổn định tuần 1' }],
      [27, 'glucose', { value: 5.3, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Đầu tháng ổn định' }],
      [24, 'glucose', { value: 5.4, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Ổn định' }],
      [27, 'spo2', { value: 98, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Bình thường' }],
      [24, 'spo2', { value: 98, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Bình thường' }],
      // Tuần 2 (-21..-15): Cân nặng bắt đầu nhích giảm, ngủ giảm nhẹ
      [20, 'sleep', { sleepMode: 'clock', start: '22:30', wake: '05:45', previousDay: true, note: 'Ngủ 7,25 giờ' }],
      [18, 'sleep', { sleepMode: 'clock', start: '23:00', wake: '05:45', previousDay: true, note: 'Ngủ muộn hơn' }],
      [16, 'sleep', { sleepMode: 'clock', start: '22:45', wake: '05:45', previousDay: true, note: 'Ngủ 7 giờ' }],
      [20, 'activity', { activity: 'Đi dạo', duration: 30, note: 'Đi dạo sáng' }],
      [18, 'activity', { activity: 'Tưới cây', duration: 20, note: 'Vận động vừa phải' }],
      [16, 'activity', { activity: 'Đi dạo', duration: 25, note: 'Đi bộ nhẹ' }],
      [20, 'weight', { value: 53.8, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Giảm nhẹ so với tuần 1' }],
      [16, 'weight', { value: 53.5, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Ngoại ăn hơi ít' }],
      [20, 'glucose', { value: 5.7, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Ổn định' }],
      [17, 'glucose', { value: 5.9, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Nhích nhẹ cuối tuần 2' }],
      [20, 'spo2', { value: 97, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Ổn định' }],
      [17, 'spo2', { value: 97, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Ổn định' }],
      // Tuần 3 (-14..-8): Mất ngủ 2 đêm, 1 ngày không vận động, đường huyết tăng lên vùng cao
      [13, 'sleep', { sleepMode: 'clock', start: '23:45', wake: '05:15', previousDay: true, note: 'Ngủ ít (5,5 giờ)' }],
      [11, 'sleep', { sleepMode: 'clock', start: '00:30', wake: '05:30', previousDay: false, note: 'Mất ngủ 5 giờ' }],
      [9, 'sleep', { sleepMode: 'clock', start: '22:45', wake: '05:45', previousDay: true, note: 'Ngủ 7 giờ' }],
      [13, 'activity', { activity: 'Đi dạo', duration: 15, note: 'Đi ngắn vì hơi mệt' }],
      [11, 'activity', { activity: 'Không vận động', note: 'Ở trong phòng nghỉ ngơi sau đêm mất ngủ' }],
      [9, 'activity', { activity: 'Tưới cây', duration: 15, note: 'Vận động nhẹ' }],
      [13, 'weight', { value: 53.0, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Giảm tiếp ở tuần 3' }],
      [10, 'weight', { value: 52.6, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Xu hướng giảm cân liên tục' }],
      [12, 'glucose', { value: 7.2, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Bắt đầu vượt 7,0 mmol/L' }],
      [9, 'glucose', { value: 7.8, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Cao hơn mức nền thường ngày' }],
      [12, 'spo2', { value: 95, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Giảm xuống biên dưới' }],
      [9, 'spo2', { value: 93, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Bắt đầu thấp dưới 95%' }],
      // Tuần 4 (-7..0): Kéo dài sang tuần 4 — mất ngủ 3 đêm, 2 ngày không vận động, cân nặng 51,2kg, đường huyết 8,2–8,6 & SpO2 92–93%
      [6, 'sleep', { sleepMode: 'clock', start: '00:30', wake: '05:30', previousDay: false, note: 'Mất ngủ (5 giờ)' }],
      [4, 'sleep', { sleepMode: 'clock', start: '01:00', wake: '05:30', previousDay: false, note: 'Ngủ ít nhất tháng (4,5 giờ)' }],
      [2, 'sleep', { sleepMode: 'clock', start: '00:30', wake: '05:30', previousDay: false, note: 'Vẫn khó ngủ (5 giờ)' }],
      [0, 'sleep', { sleepMode: 'clock', start: '23:15', wake: '05:45', previousDay: true, note: 'Ngủ 6,5 giờ' }],
      [6, 'activity', { activity: 'Không vận động', note: 'Mệt mỏi, không ra ngoài đi dạo' }],
      [4, 'activity', { activity: 'Không vận động', note: 'Ngủ ít, than uể oải nên nghỉ tại giường' }],
      [2, 'activity', { activity: 'Đi dạo', duration: 10, note: 'Đi nhẹ trong sân 10 phút' }],
      [0, 'activity', { activity: 'Tưới cây', duration: 15, note: 'Vận động nhẹ buổi sáng' }],
      [6, 'weight', { value: 52.0, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Giảm thêm so với tuần 3' }],
      [3, 'weight', { value: 51.6, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Giảm cân rõ trong tháng' }],
      [0, 'weight', { value: 51.2, measuredTime: '07:30', source: 'Cân tại nhà', note: 'Giảm tổng 3,2 kg so với đầu tháng' }],
      [5, 'glucose', { value: 8.6, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Đường huyết lúc đói tăng cao nhất tháng' }],
      [2, 'glucose', { value: 8.2, unit: 'mmol/L', context: 'fasting', measuredTime: '07:15', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Duy trì cao qua 2 tuần liên tiếp — cần bác sĩ xem lại chế độ ăn & thuốc' }],
      [5, 'spo2', { value: 92, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 3)', note: 'Dưới 95%, cần khám kiểm tra hô hấp/tim mạch' }],
      [2, 'spo2', { value: 93, measuredTime: '07:20', source: 'Bác sĩ tư khám tại nhà (Thứ 6)', note: 'Vẫn dưới 95% qua 2 tuần liên tiếp' }],
    ];
    pushAll(records, d30);
    return records;
  }
  root.MykaCareJournal = { metrics, activities, today, dayAt, create, save, summarize, summarizeVitals, examples };
})(typeof module === 'object' ? module.exports : window);
