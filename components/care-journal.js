(function () {
  const journal = window.MykaCareJournal;
  const { metrics, activities } = journal;
  const fieldStyle = 'mt-1 block w-full rounded-xl border border-slate-300 bg-white p-3';
  const contextLabels = { fasting: 'Lúc đói', after_meal: 'Sau ăn', unknown: 'Chưa rõ' };
  const format = number => number == null ? 'Chưa có thời lượng' :
    number.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  const dateLabel = day => day.split('-').slice(1).reverse().join('/');
  const empty = () => ({
    day: journal.today(), sleepMode: 'clock', start: '', wake: '', previousDay: true,
    duration: '', activity: activities[0], note: '', value: '', measuredTime: '',
    unit: 'mmol/L', context: 'unknown', source: ''
  });

  const DEMO_PRESETS = [
    { days: 7, short: '7 ngày (Ổn định)', icon: '✨', badge: 'Tuần 1 · Ổn định' },
    { days: 14, short: '14 ngày (Biến động nhẹ)', icon: '📊', badge: '2 tuần · Bắt đầu dao động' },
    { days: 21, short: '21 ngày (Cần chú ý)', icon: '⚠️', badge: '3 tuần · Chỉ số ngoài ngưỡng' },
    { days: 30, short: '30 ngày (Tái khám)', icon: '🏥', badge: '1 tháng · Đề xuất tái khám' },
  ];

  function Trend({ summary, label, unit, days, bar, onLoadPreset }) {
    if (!summary.points.length) return <div className="my-2 rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/70 p-5 text-center sm:p-6">
      <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-sky-100 text-xl text-sky-700">
        📊
      </div>
      <h4 className="mt-2.5 text-sm sm:text-base font-bold text-slate-900">
        Chưa có dữ liệu {label ? label.toLowerCase() : ''} để vẽ biểu đồ
      </h4>
      <p className="mx-auto mt-2 max-w-md text-xs sm:text-sm text-slate-600 leading-relaxed">
        <strong>Chỉ dẫn hiển thị:</strong> Nhập từ <strong>1 ngày</strong> để bắt đầu xem biểu đồ cột/đường; nhập từ <strong>2 ngày</strong> để hiển thị khoảng dao động; và tối thiểu <strong>3 ngày/tuần</strong> để phân tích xu hướng ổn định sinh hoạt.
      </p>
      {onLoadPreset && <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
        {DEMO_PRESETS.map(p => (
          <button
            key={p.days}
            type="button"
            onClick={() => onLoadPreset(p.days)}
            className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-sky-700 transition"
          >
            <span>{p.icon} Mẫu {p.short}</span>
          </button>
        ))}
      </div>}
      <p className="mt-2 text-[11px] text-slate-500">
        Hoặc điền biểu mẫu bên cạnh để lưu kết quả thực tế đầu tiên cho Ngoại.
      </p>
    </div>;
    const max = Math.max(1, ...summary.points.map(p => p.value));
    const x = p => {
      const dayIndex = (Date.parse(p.day) - Date.parse(summary.begin)) / 86400000;
      const [hour, minute] = (p.time || '12:00').split(':').map(Number);
      return 88 + (dayIndex + (hour * 60 + minute) / 1440) / days * 596;
    };
    const y = p => 206 - p.value / max * 155;
    const tickStep = days <= 7 ? 1 : days <= 14 ? 2 : days <= 21 ? 3 : 5;
    return <svg viewBox="0 0 720 260" className="w-full" role="img" aria-label={`Biểu đồ ${label} trong ${days} ngày`}>
      {(bar && max % 2 ? [0, 1] : [0, 0.5, 1]).map(part => <g key={part}>
        <line x1="88" x2="684" y1={206 - part * 155} y2={206 - part * 155} stroke="#cbd5e1" />
        <text x="78" y={211 - part * 155} textAnchor="end" fontSize="17" fill="#475569">{format(max * part)}</text>
      </g>)}
      <text x="88" y="26" fontSize="19" fill="#475569">{unit}</text>
      {Array.from({ length: days }, (_, i) => i).filter(i => i % tickStep === 0 || i === days - 1).map(i => {
        const day = journal.dayAt(summary.begin, i);
        return <text key={day} x={x({ day })} y="240" fontSize="16" fill="#475569" textAnchor="middle">{dateLabel(day)}</text>;
      })}
      {!bar && summary.points.slice(1).map((point, i) => {
        const previous = summary.points[i];
        const maxGapDays = days > 7 ? 7 : 2;
        if (Date.parse(point.day) - Date.parse(previous.day) > maxGapDays * 86400000) return null;
        return <line key={i} x1={x(previous)} y1={y(previous)} x2={x(point)} y2={y(point)}
          stroke="#1760ad" strokeWidth="3" />;
      })}
      {summary.points.map((point, i) => {
        const title = <title>{dateLabel(point.day)} {point.time || ''}: {format(point.value)} {unit}</title>;
        const width = Math.min(32, 410 / days);
        return bar && point.value > 0
          ? <rect key={i} x={x(point) - width / 2} y={y(point)} width={width} height={206 - y(point)}
            rx="3" fill="#1760ad">{title}</rect>
          : bar
            ? <text key={i} x={x(point)} y="200" textAnchor="middle" fontSize="17" fill="#475569">{title}0</text>
            : <circle key={i} cx={x(point)} cy={y(point)} r="6" fill="#1760ad">{title}</circle>;
      })}
    </svg>;
  }

  function SleepHighlight({ summary, days }) {
    const missing = days - summary.coverage;
    const spreadMinutes = Math.round((summary.spread ?? 0) * 60);
    const longest = summary.points.reduce((max, point) =>
      !max || point.value > max.value ? point : max, null);
    const shortest = summary.points.reduce((min, point) =>
      !min || point.value < min.value ? point : min, null);
    const shortNights = summary.points.filter(p => p.value < 6);
    const enoughToCompare = summary.coverage >= 2;
    const evenDuration = enoughToCompare && spreadMinutes <= 60 && shortNights.length === 0;
    const tone = shortNights.length >= 2
      ? 'border-amber-300 bg-amber-50'
      : 'border-teal-200 bg-teal-50';
    const titleTone = shortNights.length >= 2 ? 'text-amber-950' : 'text-teal-900';
    const observation = !enoughToCompare
      ? 'Chưa đủ ghi nhận để xem thời lượng ngủ có đều giữa các ngày.'
      : evenDuration
        ? `Trong ${missing ? 'các ngày đã ghi' : `${days} ngày qua`}, thời lượng ngủ của Ngoại khá đều (${format(summary.mean)} giờ/đêm). Ngày ngủ nhiều nhất và ít nhất chỉ chênh ${spreadMinutes} phút.`
        : `Ngày ${dateLabel(longest.day)} Ngoại ngủ nhiều nhất (${format(longest.value)} giờ), còn ngày ${dateLabel(shortest.day)} ngủ ít nhất (${format(shortest.value)} giờ) — chênh lệch ${spreadMinutes} phút.`;
    return <aside aria-label="Điểm đáng chú ý về giấc ngủ" className={`mt-3 rounded-xl border ${tone} p-3.5 text-sm text-slate-800 space-y-1`}>
      <p className={`font-bold ${titleTone}`}>Điểm đáng chú ý về giấc ngủ ({days} ngày)</p>
      <p>{observation}</p>
      {shortNights.length > 0 && <p className="font-medium text-amber-900">
        Ghi nhận {shortNights.length} đêm Ngoại ngủ dưới 6 giờ ({shortNights.map(p => `${dateLabel(p.day)}: ${format(p.value)}h`).join(', ')}).
      </p>}
      {missing > 0 && <p>Còn {missing} ngày chưa ghi thời lượng ngủ (để trống theo quy ước ngày thiếu ≠ 0).</p>}
      {evenDuration && <p>Nếp ngủ đang ổn định; bạn có thể động viên Ngoại tiếp tục duy trì giờ nghỉ hiện tại.</p>}
      {enoughToCompare && !evenDuration && <p>Gợi ý cho người thân: gọi hỏi thăm xem Ngoại có mệt, khó ngủ hay tiểu đêm không và ghi chú lại để trao đổi với bác sĩ nếu kéo dài.</p>}
    </aside>;
  }

  function MetricHighlight({ metric, summary, days, unit }) {
    if (metric === 'sleep') return <SleepHighlight summary={summary} days={days} />;
    if (!summary.points.length) return null;

    if (metric === 'activity') {
      const activeDays = summary.points.filter(p => p.value > 0).length;
      const inactiveDays = summary.points.filter(p => p.value === 0);
      const alert = inactiveDays.length >= 2;
      const tone = alert ? 'border-amber-300 bg-amber-50' : inactiveDays.length === 1 ? 'border-sky-200 bg-sky-50' : 'border-teal-200 bg-teal-50';
      const headTone = alert ? 'text-amber-950' : inactiveDays.length === 1 ? 'text-sky-950' : 'text-teal-900';
      return <aside aria-label="Điểm đáng chú ý về vận động" className={`mt-3 rounded-xl border ${tone} p-3.5 text-sm text-slate-800 space-y-1`}>
        <p className={`font-bold ${headTone}`}>Nhận xét vận động ({days} ngày)</p>
        {inactiveDays.length === 0 ? (
          <p>Trong {activeDays} ngày đã ghi nhận, Ngoại duy trì vận động đều đặn và chưa có ngày nào nghỉ hoàn toàn. Bạn có thể khuyến khích Ngoại giữ thói quen đi dạo, tưới cây nhẹ nhàng.</p>
        ) : (
          <>
            <p>Ghi nhận <strong>{inactiveDays.length} ngày không vận động</strong> ({inactiveDays.map(p => dateLabel(p.day)).join(', ')}) so với {activeDays} ngày có vận động trong kỳ {days} ngày.</p>
            <p>{alert
              ? 'Số ngày giảm vận động lặp lại nhiều lần, thường đi kèm những đêm ngủ ít. Gợi ý: hỏi thăm thể trạng, đau mỏi khớp và chia sẻ với bác sĩ khi tái khám.'
              : 'Gợi ý: gọi hỏi thăm Ngoại về ngày không vận động để nắm rõ do mệt mỏi hay thời tiết.'}</p>
          </>
        )}
      </aside>;
    }

    const first = summary.points[0];
    const last = summary.points.at(-1);
    const delta = summary.points.length >= 2 ? last.value - first.value : 0;

    if (metric === 'glucose') {
      const highThr = unit === 'mg/dL' ? 126 : 7.0;
      const watchThr = unit === 'mg/dL' ? 112 : 6.2;
      const highPts = summary.points.filter(p => p.value >= highThr);
      const watchPts = summary.points.filter(p => p.value >= watchThr && p.value < highThr);
      const maxPt = summary.points.reduce((a, b) => (b.value > a.value ? b : a), summary.points[0]);
      const tone = highPts.length ? 'border-rose-300 bg-rose-50' : watchPts.length ? 'border-amber-300 bg-amber-50' : 'border-teal-200 bg-teal-50';
      const headTone = highPts.length ? 'text-rose-950' : watchPts.length ? 'text-amber-950' : 'text-teal-900';
      return <aside aria-label="Nhận xét đường huyết" className={`mt-3 rounded-xl border ${tone} p-3.5 text-sm text-slate-800 space-y-1`}>
        <p className={`font-bold ${headTone}`}>Nhận xét đường huyết ({days} ngày · mốc tham chiếu lúc đói &lt; {highThr} {unit})</p>
        {highPts.length > 0 ? (
          <>
            <p>Có <strong>{highPts.length}/{summary.points.length} lần đo vượt ngưỡng tham chiếu {highThr} {unit}</strong> (cao nhất <strong>{format(maxPt.value)} {unit}</strong> ngày {dateLabel(maxPt.day)}){summary.points.length >= 2 ? `, tăng ${delta >= 0 ? '+' : ''}${format(delta)} ${unit} so với đầu kỳ` : ''}.</p>
            <p className="font-medium text-rose-900">Gợi ý an toàn (không tự ý đổi thuốc): rà soát lại chế độ ăn ít tinh bột/đường và gửi bảng số đo kèm nguồn bác sĩ tư để bác sĩ chuyên môn xem xét điều chỉnh chế độ ăn hoặc phác đồ thuốc phù hợp.</p>
          </>
        ) : watchPts.length > 0 ? (
          <>
            <p>Đường huyết có xu hướng nhích lên vùng cận ngưỡng ({format(first.value)} → {format(last.value)} {unit} trong {days} ngày).</p>
            <p>Gợi ý: theo dõi thêm bữa ăn tối và nhắc Ngoại đo đúng khung lúc đói ở lần kiểm tra tiếp theo cùng bác sĩ tư.</p>
          </>
        ) : (
          <p>Tất cả {summary.points.length} lần đo trong kỳ ({format(summary.mean)} {unit} trung bình) đều nằm trong khoảng tham chiếu ổn định. Tiếp tục giữ chế độ ăn và lịch theo dõi định kỳ.</p>
        )}
      </aside>;
    }

    if (metric === 'spo2') {
      const lowPts = summary.points.filter(p => p.value < 95);
      const borderPts = summary.points.filter(p => p.value === 95);
      const minPt = summary.points.reduce((a, b) => (b.value < a.value ? b : a), summary.points[0]);
      const tone = lowPts.length ? 'border-rose-300 bg-rose-50' : borderPts.length ? 'border-amber-300 bg-amber-50' : 'border-teal-200 bg-teal-50';
      const headTone = lowPts.length ? 'text-rose-950' : borderPts.length ? 'text-amber-950' : 'text-teal-900';
      return <aside aria-label="Nhận xét SpO2" className={`mt-3 rounded-xl border ${tone} p-3.5 text-sm text-slate-800 space-y-1`}>
        <p className={`font-bold ${headTone}`}>Nhận xét SpO₂ ({days} ngày · mức nền bình thường 95–100%)</p>
        {lowPts.length > 0 ? (
          <>
            <p>Có <strong>{lowPts.length}/{summary.points.length} lần đo dưới 95%</strong> (thấp nhất <strong>{format(minPt.value)}%</strong> ngày {dateLabel(minPt.day)}){summary.points.length >= 2 ? `, giảm ${format(Math.abs(delta))}% so với đầu kỳ` : ''}.</p>
            <p className="font-medium text-rose-900">Gợi ý an toàn: hỏi thăm ngay xem Ngoại có mệt, chóng mặt hay hụt hơi không và liên hệ bác sĩ sớm để kiểm tra hô hấp/tim mạch; không tự ý xử lý tại nhà.</p>
          </>
        ) : borderPts.length > 0 ? (
          <p>SpO₂ giảm nhẹ về biên dưới 95% so với đầu kỳ ({format(first.value)}% → {format(last.value)}%). Gợi ý: tiếp tục đo đối chiếu 2 lần/tuần và quan sát nhịp thở khi Ngoại đi lại.</p>
        ) : (
          <p>SpO₂ duy trì ổn định trong ngưỡng bình thường (trung bình {format(summary.mean)}%, dao động nhỏ). Tiếp tục theo dõi định kỳ cùng bác sĩ tư.</p>
        )}
      </aside>;
    }

    if (metric === 'weight') {
      const dropped = -delta;
      const tone = dropped >= 1.8 ? 'border-rose-300 bg-rose-50' : dropped >= 0.8 ? 'border-amber-300 bg-amber-50' : 'border-teal-200 bg-teal-50';
      const headTone = dropped >= 1.8 ? 'text-rose-950' : dropped >= 0.8 ? 'text-amber-950' : 'text-teal-900';
      return <aside aria-label="Nhận xét cân nặng" className={`mt-3 rounded-xl border ${tone} p-3.5 text-sm text-slate-800 space-y-1`}>
        <p className={`font-bold ${headTone}`}>Nhận xét cân nặng ({days} ngày)</p>
        {dropped >= 1.8 ? (
          <>
            <p>Cân nặng giảm liên tiếp <strong>-{format(dropped)} kg</strong> trong {days} ngày (từ {format(first.value)} kg ngày {dateLabel(first.day)} xuống {format(last.value)} kg ngày {dateLabel(last.day)}).</p>
            <p className="font-medium text-rose-900">Gợi ý: sụt cân kéo dài kết hợp thay đổi đường huyết/giấc ngủ là thông tin quan trọng — nên mang chuỗi cân nặng này theo khi tái khám để bác sĩ đánh giá dinh dưỡng và tìm nguyên nhân.</p>
          </>
        ) : dropped >= 0.8 ? (
          <p>Cân nặng giảm nhẹ <strong>-{format(dropped)} kg</strong> so với đầu kỳ ({format(first.value)} → {format(last.value)} kg). Gợi ý: hỏi thăm khẩu vị và lượng ăn mỗi bữa của Ngoại.</p>
        ) : (
          <p>Cân nặng giữ tương đối ổn định quanh mức {format(summary.mean)} kg trong {days} ngày qua (biến động nhỏ {format(Math.abs(delta))} kg).</p>
        )}
      </aside>;
    }
    return null;
  }

  window.CareJournal = function CareJournal({ elderId, days, onChangeDays, bpContext, onOpenSchedule }) {
    const storageKey = `myka_care_journal_v1:${elderId}`;
    function read() {
      const rows = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (!Array.isArray(rows)) throw new Error('Dữ liệu nhật ký không hợp lệ.');
      return rows;
    }
    const [records, setRecords] = React.useState(() => {
      try { return read(); } catch { return []; }
    });
    const [activePreset, setActivePreset] = React.useState(null);
    const [metric, setMetric] = React.useState('sleep');
    const [draft, setDraft] = React.useState(empty);
    const [editing, setEditing] = React.useState(null);
    const [message, setMessage] = React.useState('');
    const [error, setError] = React.useState('');
    const [unit, setUnit] = React.useState('mmol/L');
    const [context, setContext] = React.useState('all');
    const end = journal.today();
    const summary = journal.summarize(records, metric, end, days, unit, context);
    const previous = journal.summarize(records, metric, journal.dayAt(end, -days), days, unit, context);
    const displayUnit = metric === 'glucose' ? unit : metrics[metric].unit;
    const mixedGlucose = metric === 'glucose' && context === 'all' &&
      new Set([...summary.selected, ...previous.selected].map(row => row.context)).size > 1;
    const lastPoint = summary.points.at(-1);
    const earlierPoint = summary.points.findLast(point => point.day !== lastPoint?.day);
    const missing = ['sleep', 'activity'].filter(key => !records.some(row =>
      row.metric === key && row.day >= summary.begin && row.day <= end && row.value !== null
    )).map(key => metrics[key].label);
    const field = key => ({ value: draft[key], onChange: e => setDraft({ ...draft, [key]: e.target.value }) });
    const clear = () => { setEditing(null); setDraft(empty()); setError(''); };
    const save = event => {
      event.preventDefault();
      setError('');
      setMessage('');
      try {
        const record = journal.create(metric, draft, editing || crypto.randomUUID(), end);
        const next = journal.save(read(), record);
        localStorage.setItem(storageKey, JSON.stringify(next));
        setRecords(next);
        if (metric === 'glucose') { setUnit(record.unit); setContext('all'); }
        clear();
        setMessage('Đã lưu bản ghi trên trình duyệt này.');
      } catch (err) { setError(err.message); }
    };
    const formRef = React.useRef(null);
    const edit = record => {
      setEditing(record.id);
      let editDuration = '';
      if (record.metric === 'activity') {
        editDuration = record.minutes ?? '';
      } else if (record.metric === 'sleep') {
        editDuration = record.value != null ? record.value : (record.duration ? (Number(record.duration) > 24 ? (Number(record.duration)/60).toFixed(1) : record.duration) : '');
      } else {
        editDuration = record.duration ?? '';
      }
      setDraft({ ...empty(), ...record,
        duration: editDuration,
        value: record.value ?? '' });
      setError('');
      setMessage(`Đang chỉnh sửa bản ghi ngày ${dateLabel(record.day)}. Hãy điều chỉnh và bấm Lưu thay đổi.`);
      if (formRef.current) {
        formRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        formRef.current.classList.add('ring-4', 'ring-blue-400');
        setTimeout(() => {
          if (formRef.current) formRef.current.classList.remove('ring-4', 'ring-blue-400');
        }, 1800);
      }
    };
    const loadPreset = presetDays => {
      setError('');
      try {
        const rows = journal.examples(end, presetDays);
        localStorage.setItem(storageKey, JSON.stringify(rows));
        setRecords(rows);
        setActivePreset(presetDays);
        if (onChangeDays) onChangeDays(presetDays);
        setMessage(`Đã nạp kịch bản demo ${presetDays} ngày (${rows.length} bản ghi đủ 5 chỉ số). Bạn có thể chuyển từng thẻ chỉ số hoặc đổi mốc 7 / 14 / 21 / 30 ngày để đối chiếu.`);
      } catch (err) { setError(err.message); }
    };
    const coverageLabel = metric === 'sleep' ? 'đêm có thời lượng' : 'ngày có dữ liệu';
    const totalActivities = summary.points.reduce((sum, p) => sum + p.value, 0);
    const activeDays = summary.points.filter(p => p.value > 0).length;
    const inactiveDays = summary.points.filter(p => p.value === 0);
    const missingDays = days - summary.coverage;
    const isExternal = !['sleep', 'activity'].includes(metric);
    const sleepSummary = journal.summarize(records, 'sleep', end, days);
    const activitySummary = journal.summarize(records, 'activity', end, days);
    const glucoseSummary = journal.summarize(records, 'glucose', end, days, 'mmol/L', 'all');
    const spo2Summary = journal.summarize(records, 'spo2', end, days);
    const weightSummary = journal.summarize(records, 'weight', end, days);
    const sleepByDay = new Map(sleepSummary.points.map(point => [point.day, point.value]));
    const noActivityDays = activitySummary.points.filter(point => point.value === 0);
    const pairedDays = activitySummary.points.filter(point => sleepByDay.has(point.day)).length;
    const lastInactive = noActivityDays.at(-1);
    const shortSleepCount = sleepSummary.points.filter(p => p.value < 6).length;
    const highGlucoseCount = glucoseSummary.points.filter(p => p.value >= 7.0).length;
    const watchGlucoseCount = glucoseSummary.points.filter(p => p.value >= 6.2 && p.value < 7.0).length;
    const lowSpo2Count = spo2Summary.points.filter(p => p.value < 95).length;
    const borderSpo2Count = spo2Summary.points.filter(p => p.value === 95).length;
    const weightDrop = weightSummary.points.length >= 2
      ? weightSummary.points[0].value - weightSummary.points.at(-1).value
      : 0;
    const hasRecordsInWindow = [sleepSummary, activitySummary, glucoseSummary, spo2Summary, weightSummary]
      .some(s => s.points.length > 0);
    const overallTier = !hasRecordsInWindow
      ? 'empty'
      : (highGlucoseCount > 0 || lowSpo2Count > 0 || weightDrop >= 1.8)
        ? (days >= 30 ? 'checkup30' : 'attention')
        : (shortSleepCount > 0 || noActivityDays.length > 0 || watchGlucoseCount > 0 || borderSpo2Count > 0 || weightDrop >= 0.8)
          ? 'watch'
          : 'stable';
    const followUp = Object.entries(metrics).filter(([key]) => !['sleep', 'activity'].includes(key))
      .map(([key, item]) => ({
        label: item.label,
        last: records.filter(row => row.metric === key && row.day <= end && row.value != null)
          .reduce((latest, row) => row.day > latest ? row.day : latest, '')
      }));
    return <section className="my-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6" aria-label="Nhật ký sức khỏe">
      <h2 className="text-xl font-bold">Nhật ký sức khỏe do người thân ghi</h2>
      <p className="mt-1 text-sm text-slate-600">Hồ sơ {elderId} · Bản trình diễn lưu trên trình duyệt này. Chỉ nhập dữ liệu giả lập.</p>
      <aside className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm">
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex-1 min-w-[16rem]">
              <p className="font-bold text-sky-950">💡 Hướng dẫn & Kịch bản nạp dữ liệu mẫu cho demo (7 · 14 · 21 · 30 ngày)</p>
              <p className="mt-1 text-slate-700">
                Đây là nhật ký sức khỏe do người thân tự ghi nhận sau khi hỏi thăm Ngoại hoặc nhận kết quả từ bác sĩ tư (tách biệt với Huyết áp từ API Myka).
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {missing.length
                  ? `Hiện tại chưa có số liệu cho: ${missing.join(', ')}. Chọn 1 trong 4 kịch bản mẫu bên dưới hoặc tự nhập ở biểu mẫu.`
                  : `Đang hiển thị dữ liệu trong kỳ ${days} ngày${activePreset ? ` (Kịch bản mẫu ${activePreset} ngày)` : ''}. Bấm đổi từng mốc 7 / 14 / 21 / 30 ngày để xem biểu đồ và nhận xét thay đổi.`}
              </p>
            </div>
            {records.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Đặt lại nhật ký về trạng thái trống ban đầu để kiểm tra giao diện?')) {
                    localStorage.removeItem(storageKey);
                    setRecords([]);
                    setActivePreset(null);
                    setMessage('Đã đặt lại dữ liệu nhật ký về trạng thái ban đầu.');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition shrink-0"
              >
                <span>Đặt lại về trống</span>
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1" role="group" aria-label="Chọn kịch bản dữ liệu mẫu">
            {DEMO_PRESETS.map(p => {
              const isActive = activePreset === p.days && days === p.days && records.length > 0;
              return (
                <button
                  key={p.days}
                  type="button"
                  onClick={() => loadPreset(p.days)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold shadow-sm transition ${isActive
                    ? 'bg-blue-800 text-white ring-2 ring-blue-300'
                    : 'bg-white text-sky-900 border border-sky-300 hover:bg-sky-600 hover:text-white hover:border-sky-600'}`}
                >
                  <span>{p.icon} Mẫu {p.short}</span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>
      <div className="my-4 flex flex-wrap gap-2" aria-label="Chọn chỉ số">
        {Object.entries(metrics).map(([key, item]) => <button key={key} type="button" aria-pressed={key === metric}
          onClick={() => { setMetric(key); clear(); setMessage(''); }}
          className={`rounded-full border px-4 py-2 text-sm font-semibold ${key === metric ? 'bg-blue-700 text-white' : 'bg-white text-blue-900'}`}>
          {item.label}
        </button>)}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <form ref={formRef} onSubmit={save} className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/80 p-5 shadow-sm transition-all duration-300">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900">{editing ? 'Sửa ghi nhận' : 'Thêm ghi nhận'} {metrics[metric].label.toLocaleLowerCase('vi')}</h3>
            {editing && <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">Đang sửa</span>}
          </div>
          <label className="block">{metric === 'sleep' ? 'Ngày thức dậy' : isExternal ? 'Ngày đo' : 'Ngày hoạt động'}
            <input required type="date" max={end} className={fieldStyle} {...field('day')} />
          </label>
          {metric === 'sleep' && <>
            <p className="text-sm text-slate-700">Nguồn: Ngoại kể khi người thân hỏi thăm. Ghi giờ bắt đầu ngủ nếu Ngoại nhớ.</p>
            <label className="block">Cách ghi
              <select className={fieldStyle} {...field('sleepMode')}><option value="clock">Giờ ngủ và giờ thức</option><option value="duration">Thời lượng ước tính</option></select>
            </label>
            {draft.sleepMode === 'clock' ? <>
              <div className="grid grid-cols-2 gap-3">
                <label>Giờ bắt đầu ngủ<input type="time" className={fieldStyle} {...field('start')} /></label>
                <label>Giờ thức dậy<input type="time" className={fieldStyle} {...field('wake')} /></label>
              </div>
              <label className="flex items-center gap-2"><input type="checkbox" checked={draft.previousDay}
                onChange={e => setDraft({ ...draft, previousDay: e.target.checked })} /> Bắt đầu ngủ từ hôm trước</label>
            </> : <label className="block">Thời lượng ước tính (giờ)<input required type="number" step="0.1" min="0.5" max="24" className={fieldStyle} placeholder="Ví dụ: 7 hoặc 7.5" {...field('duration')} /></label>}
          </>}
          {metric === 'activity' && <>
            <p className="text-sm text-slate-700">Nguồn: Ngoại kể khi người thân hỏi thăm.</p>
            <label className="block">Hoạt động<select className={fieldStyle} {...field('activity')}>{activities.map(a => <option key={a}>{a}</option>)}</select></label>
            {draft.activity !== 'Không vận động' && <label className="block">Thời lượng (phút, nếu biết)
              <input type="number" min="1" max="1440" className={fieldStyle} {...field('duration')} />
            </label>}
          </>}
          {isExternal && <>
            <p className="text-sm text-slate-700">Nhập theo kết quả đã nhận, kèm thời điểm đo và nguồn cung cấp.</p>
            <label className="block">Nguồn kết quả
              <input required maxLength="120" className={fieldStyle} placeholder={metric === 'weight' ? 'Ví dụ: cân tại nhà' : 'Ví dụ: kết quả bác sĩ cung cấp'} {...field('source')} />
            </label>
            <label className="block">Giờ đo<input required type="time" className={fieldStyle} {...field('measuredTime')} /></label>
            <label className="block">Giá trị ({metric === 'glucose' ? draft.unit : metrics[metric].unit})
              <input required inputMode="decimal" className={fieldStyle} {...field('value')} />
            </label>
            {metric === 'glucose' && <>
              <label className="block">Đơn vị trên kết quả<select className={fieldStyle} {...field('unit')}><option>mmol/L</option><option>mg/dL</option></select></label>
              <label className="block">Bối cảnh đo<select className={fieldStyle} {...field('context')}>{Object.entries(contextLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            </>}
          </>}
          <label className="block">Ghi chú<textarea className={fieldStyle} rows="2" maxLength="300" {...field('note')} /></label>
          <div className="flex flex-wrap gap-2"><button className="rounded-xl bg-blue-700 px-5 py-3 font-bold text-white hover:bg-blue-800 transition shadow-sm">{editing ? 'Lưu thay đổi' : 'Lưu ghi nhận'}</button>
            {editing && <button type="button" onClick={clear} className="rounded-xl border border-slate-300 bg-white px-4 py-3 font-semibold text-slate-700 hover:bg-slate-50 transition">Hủy sửa</button>}</div>
          {message && <p role="status" className="text-sm text-green-800">{message}</p>}
          {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
        </form>
        <div className="min-w-0 space-y-3">
          <h3 className="font-bold">{metrics[metric].label} trong {days} ngày</h3>
          {metric === 'glucose' && <div className="grid grid-cols-2 gap-2">
            <label>Đơn vị biểu đồ<select className={fieldStyle} value={unit} onChange={e => setUnit(e.target.value)}><option>mmol/L</option><option>mg/dL</option></select></label>
            <label>Bối cảnh biểu đồ<select className={fieldStyle} value={context} onChange={e => setContext(e.target.value)}><option value="all">Tất cả</option>{Object.entries(contextLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          </div>}
          {metric === 'activity' ? <div className="space-y-1 rounded-xl bg-blue-50 p-3 text-sm">
            <p className="font-bold text-blue-950">{activeDays} ngày có vận động · {totalActivities} lượt được ghi nhận</p>
            <p>{inactiveDays.length} ngày được ghi là không vận động{inactiveDays.length ? ` (${inactiveDays.map(p => dateLabel(p.day)).join(', ')})` : ''}. {missingDays} ngày chưa có ghi nhận.</p>
          </div> : <p className="text-sm text-slate-600">{isExternal
            ? summary.selected.length ? `${summary.selected.length} kết quả đã nhập theo bộ lọc hiện tại.` : 'Chưa có kết quả đã nhập theo bộ lọc hiện tại.'
            : `${summary.coverage}/${days} ${coverageLabel}.`}</p>}
          {metric !== 'activity' && summary.points.length > 0 && <dl className="grid grid-cols-3 gap-2 rounded-xl bg-blue-50 p-3 text-sm">
            {[
              ['Gần nhất', summary.latest],
              [metric === 'activity' ? 'TB/ngày có ghi' : 'Trung bình', summary.mean],
              ['Khoảng dao động', summary.points.length > 1 ? summary.spread : null]
            ].map(([label, value]) => <div key={label}>
              <dt className="text-slate-600">{label}</dt>
              <dd className="font-bold text-blue-950">{value == null || (mixedGlucose && label !== 'Gần nhất') ? '—' : `${format(value)} ${displayUnit}`}</dd>
            </div>)}
          </dl>}
          <Trend summary={summary} label={metrics[metric].label} days={days} unit={displayUnit} bar={metric === 'activity'} onLoadPreset={!records.length ? loadPreset : null} />
          <MetricHighlight metric={metric} summary={summary} days={days} unit={displayUnit} />
          {metric === 'activity' ? <div className="space-y-1 text-sm text-slate-700">
            <p>Số 0 là ngày đã ghi không vận động. Ngày không có cột hoặc số 0 là ngày chưa ghi.</p>
            {!!inactiveDays.length && <p>Bạn có thể hỏi thăm Ngoại về {inactiveDays.length === 1 ? `ngày ${dateLabel(inactiveDays[0].day)}` : 'những ngày đã ghi không vận động'} để hiểu bối cảnh.</p>}
            <p>{missingDays === 0 && previous.coverage === days
              ? `Kỳ trước có ${previous.points.filter(p => p.value > 0).length} ngày có vận động, so với ${activeDays} ngày kỳ này.`
              : 'Cần ghi đủ ngày ở cả hai kỳ để so sánh số ngày có vận động.'}</p>
          </div> : <p className="text-sm text-slate-700">
            {mixedGlucose
              ? 'Chọn cùng bối cảnh đo để tính mức dao động và so sánh các kỳ đường huyết.'
              : summary.coverage >= 2 && previous.coverage >= 2
              ? `Trung bình kỳ này ${format(summary.mean)} ${displayUnit} (${summary.coverage} ngày có dữ liệu), kỳ trước ${format(previous.mean)} ${displayUnit} (${previous.coverage} ngày). Xem lại thời điểm và nguồn nếu thấy thay đổi.`
              : earlierPoint
                ? `Ghi nhận gần nhất ngày ${dateLabel(lastPoint.day)} là ${format(lastPoint.value)} ${displayUnit}, so với ${format(earlierPoint.value)} ${displayUnit} ngày ${dateLabel(earlierPoint.day)}. Chưa đủ dữ liệu để so sánh hai kỳ.`
                : 'Chưa đủ điểm đo để mô tả thay đổi.'}
            {' '}{isExternal ? 'Khoảng trống thể hiện ngày không có kết quả trong bộ lọc.' : 'Ngày chưa ghi được để trống.'}
          </p>}
          {!!summary.selected.length && <ul className="divide-y rounded-xl border border-slate-200">
            {summary.selected.slice().sort((a, b) => b.day.localeCompare(a.day) || (b.measuredTime || '').localeCompare(a.measuredTime || '')).map(r => <li key={r.id} className="flex items-start justify-between gap-3 p-3 text-sm">
              <div><p className="font-semibold">{dateLabel(r.day)} {r.measuredTime || ''} · {r.metric === 'activity' ?
                r.activity + (r.minutes == null ? '' : ` (${r.minutes} phút)`) : format(r.value) + (r.value == null ? '' : ` ${r.unit}`)}</p>
                <p className="text-slate-600">{r.recordedBy} ghi · {r.source}{r.metric === 'glucose' ? ` · ${contextLabels[r.context]}` : ''}</p>
                {r.metric === 'sleep' && r.start && r.wake && <p className="text-slate-600">
                  Ngủ {r.start}{r.previousDay ? ' hôm trước' : ''} · Thức {r.wake}
                </p>}
                {r.note && <p className="text-slate-600">{r.note}</p>}</div>
              <button type="button" className="font-semibold text-blue-700" onClick={() => edit(r)}>Sửa</button>
            </li>)}
          </ul>}
        </div>
      </div>
      <section className="mt-6 space-y-4 rounded-2xl border border-blue-200 bg-blue-50 p-4 sm:p-6" aria-label="Tổng kết chăm sóc">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-blue-950">Tổng kết chăm sóc · {days} ngày</h3>
            <p className="text-sm text-slate-700">{dateLabel(sleepSummary.begin)}–{dateLabel(end)} · Nhật ký người thân ghi kết hợp đối chiếu Huyết áp API Myka</p>
          </div>
          {overallTier !== 'empty' && (
            <span className={`rounded-full px-3 py-1 text-xs font-bold border ${
              overallTier === 'checkup30' ? 'bg-rose-100 text-rose-900 border-rose-300'
              : overallTier === 'attention' ? 'bg-amber-100 text-amber-950 border-amber-300'
              : overallTier === 'watch' ? 'bg-sky-100 text-sky-900 border-sky-300'
              : 'bg-emerald-100 text-emerald-900 border-emerald-300'
            }`}>
              {overallTier === 'checkup30' ? '🏥 Chuỗi 30 ngày: Khuyến nghị tạo lịch tái khám'
                : overallTier === 'attention' ? '⚠️ Nhiều chỉ số cần chú ý · Trao đổi bác sĩ sớm'
                : overallTier === 'watch' ? '📊 Bắt đầu có biến động nhẹ · Theo dõi sát'
                : '✓ Ổn định so với mức nền thường ngày'}
            </span>
          )}
        </div>
        <p className="text-sm">{sleepSummary.coverage}/{days} ngày có thời lượng ngủ · {activitySummary.points.filter(p => p.value > 0).length} ngày có vận động · {pairedDays} ngày có cả hai ghi nhận{weightSummary.points.length ? ` · ${weightSummary.points.length} lần cân` : ''}{glucoseSummary.points.length ? ` · ${glucoseSummary.points.length} lần đường huyết` : ''}{spo2Summary.points.length ? ` · ${spo2Summary.points.length} lần SpO₂` : ''}.</p>

        {overallTier !== 'empty' && (
          <article className={`rounded-xl border p-4 text-sm space-y-2 ${
            overallTier === 'checkup30' ? 'border-rose-300 bg-rose-50/90'
            : overallTier === 'attention' ? 'border-amber-300 bg-amber-50/90'
            : overallTier === 'watch' ? 'border-sky-200 bg-white'
            : 'border-emerald-200 bg-emerald-50/80'
          }`}>
            <p className="font-bold text-slate-900">
              Nhận định tổng hợp {days} ngày (Đối chiếu Huyết áp API Myka + 5 chỉ số người thân ghi)
            </p>
            {bpContext && bpContext.observedDays > 0 && (
              <p className="text-slate-700">
                <strong>Cơ sở Huyết áp &amp; Nhịp tim (Snapshot API Myka):</strong> Trung bình {bpContext.avgSys}/{bpContext.avgDia} mmHg · Nhịp tim TB {bpContext.avgHr} lần/phút trên {bpContext.observedDays} ngày có số đo ({bpContext.readingsCount} bản ghi trong kỳ {days} ngày) — dao động tương đối ổn định.
              </p>
            )}
            {overallTier === 'stable' && (
              <p className="text-emerald-950">
                <strong>Kết luận theo dõi {days} ngày:</strong> Các chỉ số sinh hoạt (giấc ngủ đều, vận động đều), cân nặng, đường huyết lúc đói, SpO₂ và huyết áp API Myka đều duy trì ổn định so với mức nền thường ngày. Người thân có thể tiếp tục duy trì lịch nhắc uống thuốc hiện hành theo đúng chỉ định sẵn có của bác sĩ và theo dõi định kỳ.
              </p>
            )}
            {overallTier === 'watch' && (
              <p className="text-slate-800">
                <strong>Kết luận theo dõi {days} ngày:</strong> Dù nền huyết áp API Myka vẫn ổn định, nhật ký {days} ngày đã ghi nhận dấu hiệu biến động ban đầu ({[
                  shortSleepCount > 0 ? `${shortSleepCount} đêm ngủ dưới 6 giờ` : '',
                  noActivityDays.length > 0 ? `${noActivityDays.length} ngày không vận động` : '',
                  weightDrop >= 0.8 ? `cân nặng giảm -${format(weightDrop)} kg` : '',
                  watchGlucoseCount > 0 ? `đường huyết nhích lên cận ngưỡng (${format(glucoseSummary.latest)} mmol/L)` : '',
                  borderSpo2Count > 0 ? `SpO₂ chạm biên 95%` : ''
                ].filter(Boolean).join('; ')}). <strong>Gợi ý:</strong> Gọi điện hỏi thăm Ngoại về giấc ngủ và bữa ăn, tiếp tục theo dõi sát thêm và chưa tự ý thay đổi đơn thuốc.
              </p>
            )}
            {overallTier === 'attention' && (
              <p className="text-amber-950">
                <strong>Kết luận theo dõi {days} ngày:</strong> Dù huyết áp API Myka chưa tăng đột biến, chuỗi ghi nhận {days} ngày cho thấy <strong>nhiều chỉ số ngoài ngưỡng thường ngày cùng xuất hiện</strong> ({[
                  shortSleepCount > 0 ? `${shortSleepCount} đêm ngủ dưới 6 giờ` : '',
                  noActivityDays.length > 0 ? `${noActivityDays.length} ngày không vận động` : '',
                  weightDrop >= 1.5 ? `cân nặng giảm liên tiếp -${format(weightDrop)} kg` : '',
                  highGlucoseCount > 0 ? `${highGlucoseCount} lần đường huyết lúc đói ≥ 7,0 mmol/L (cao nhất ${format(Math.max(...glucoseSummary.points.map(p => p.value)))} mmol/L)` : '',
                  lowSpo2Count > 0 ? `${lowSpo2Count} lần SpO₂ < 95% (thấp nhất ${format(Math.min(...spo2Summary.points.map(p => p.value)))}%)` : ''
                ].filter(Boolean).join('; ')}). <strong>Gợi ý hành động:</strong> Liên hệ bác sĩ tư ngay trong tuần, cung cấp đầy đủ ngày giờ &amp; nguồn đo để bác sĩ kiểm tra chế độ ăn và đánh giá xem có cần điều chỉnh thuốc hay không (không tự ý đổi thuốc tại nhà).
              </p>
            )}
            {overallTier === 'checkup30' && (
              <p className="text-rose-950">
                <strong>Kết luận theo dõi 30 ngày &amp; Đề xuất đi khám định kỳ:</strong> Sau 1 tháng theo dõi đa nguồn, dù nền huyết áp API Myka vẫn dao động ổn định ({bpContext ? `${bpContext.avgSys}/${bpContext.avgDia} mmHg` : 'ổn định'}), các chỉ số do người thân &amp; bác sĩ tư ghi nhận cho thấy <strong>biến động kéo dài qua nhiều tuần</strong> ({[
                  shortSleepCount > 0 ? `${shortSleepCount} đêm ngủ dưới 6 giờ` : '',
                  noActivityDays.length > 0 ? `${noActivityDays.length} ngày không vận động` : '',
                  weightDrop >= 1.5 ? `sụt cân tích lũy -${format(weightDrop)} kg` : '',
                  highGlucoseCount > 0 ? `${highGlucoseCount} lần đường huyết lúc đói cao ≥ 7,0 mmol/L` : '',
                  lowSpo2Count > 0 ? `${lowSpo2Count} lần SpO₂ dưới 95%` : ''
                ].filter(Boolean).join('; ')}). <strong>Khuyến nghị:</strong> Không tự ý thay đổi liều thuốc đang dùng — người thân nên <strong>tạo lịch tái khám định kỳ / khám chuyên khoa sớm</strong> và mang bảng tổng hợp 30 ngày này (kèm thời điểm và nguồn đo) để bác sĩ xác định nguyên nhân và quyết định phác đồ thuốc cùng chế độ ăn phù hợp.
              </p>
            )}
            {(overallTier === 'attention' || overallTier === 'checkup30') && onOpenSchedule && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onOpenSchedule}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-800 transition"
                >
                  <span>🏥 Tạo lịch tái khám định kỳ ngay →</span>
                </button>
              </div>
            )}
          </article>
        )}

        {(sleepSummary.points.length > 0 || activitySummary.points.length > 0) && <div className="grid gap-3 xl:grid-cols-2">
          <article className="rounded-xl bg-white p-3">
            <h4 className="font-semibold">Giấc ngủ theo ngày thức dậy</h4>
            <Trend summary={sleepSummary} label="giấc ngủ" days={days} unit="giờ" onLoadPreset={!records.length ? loadPreset : null} />
            {metric !== 'sleep' && <SleepHighlight summary={sleepSummary} days={days} />}
          </article>
          <article className="rounded-xl bg-white p-3">
            <h4 className="font-semibold">Vận động theo ngày</h4>
            <Trend summary={activitySummary} label="vận động" days={days} unit="lượt" bar onLoadPreset={!records.length ? loadPreset : null} />
          </article>
        </div>}
        <p className="text-sm">Số 0 trên biểu đồ vận động là ngày đã ghi không vận động. Ngày chưa nhập được để trống.</p>
        <div className="rounded-xl bg-white p-4">
          <h4 className="font-semibold">Việc người thân có thể làm</h4>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
            <li>{lastInactive
              ? `Ngày ${dateLabel(lastInactive.day)} đã ghi 0 lượt vận động${sleepByDay.has(lastInactive.day) ? `, ngủ ${format(sleepByDay.get(lastInactive.day))} giờ` : ', chưa ghi thời lượng ngủ'}. Hỏi thêm Ngoại hôm đó sinh hoạt và cảm thấy thế nào.`
              : 'Khi hỏi thăm, có thể hỏi Ngoại dạo này ngủ thế nào và tâm trạng ra sao, rồi ghi lại điều Ngoại chia sẻ.'}</li>
            {followUp.map(({ label, last }) => <li key={label}>{label} · {last ? `Gần nhất ngày ${dateLabel(last)}` : 'Chưa có kết quả trong nhật ký'}. Có kết quả mới thì cập nhật kèm nguồn.</li>)}
          </ul>
        </div>
        <p className="text-sm text-slate-700">Tổng kết mô tả các ghi nhận hiện có theo nguyên tắc hỗ trợ theo dõi (không chẩn đoán y tế và không tự ý thay đổi đơn thuốc). Nếu có số đo hoặc triệu chứng khiến bạn lo lắng, hãy trao đổi với bác sĩ và cung cấp thời điểm, giá trị cùng nguồn đo.</p>
      </section>
    </section>;
  };
})();
