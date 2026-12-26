import { formatPhoneForDisplay, getDonationDetailData, getDonorIdNumber, getTextValue, normalizeBloodGroup } from './utils.js?v=1';

let pdfLibraryPromise;

export async function loadJsPdf() {
  if (window.jspdf?.jsPDF) return window.jspdf.jsPDF;
  if (!pdfLibraryPromise) {
    pdfLibraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js';
      script.crossOrigin = 'anonymous';
      script.integrity = 'sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3';
      script.addEventListener('load', () => resolve(window.jspdf?.jsPDF), { once: true });
      script.addEventListener('error', () => {
        script.remove();
        reject(new Error('Unable to load jsPDF'));
      }, { once: true });
      document.head.append(script);
    }).catch(error => {
      pdfLibraryPromise = undefined;
      throw error;
    });
  }
  return pdfLibraryPromise;
}

const reportDateFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const monthNames = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2000, month, 1)))
);
const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

function reportDay(date) {
  const parts = reportDateFormat.formatToParts(date);
  const part = type => parts.find(item => item.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function getDonationDay(donation) {
  for (const raw of [donation.date, donation.donationDate]) {
    if (typeof raw === 'number' && raw > 0 && Number.isFinite(new Date(raw).getTime())) {
      return reportDay(new Date(raw));
    }
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const value = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const day = new Date(`${value}T00:00:00+06:00`);
      if (!Number.isNaN(day.getTime()) && reportDay(day) === value) return value;
      continue;
    }
    const date = new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value) ? `${value}+06:00` : value);
    if (!Number.isNaN(date.getTime())) return reportDay(date);
  }
  return '';
}

function periodLabel(period) {
  if (!period) return 'All time';
  const [year, month] = period.split('-');
  return `${monthNames[Number(month) - 1]} ${year}`;
}

function displayDay(day) {
  return day ? day.split('-').reverse().join('/') : '—';
}

function previousPeriod(period) {
  const date = new Date(`${period}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 7);
}

function donorId(donation) {
  return [donation.donorId, donation.rawDonorId]
    .map(getDonorIdNumber)
    .find(id => Number.isSafeInteger(id) && id > 0);
}

export function getDonationReportData(donations, period = '', donors = []) {
  const rows = donations.filter(donation => donation && typeof donation === 'object').map(donation => {
    const day = getDonationDay(donation);
    return { donation, day, month: day.slice(0, 7), donorId: donorId(donation) };
  }).sort((a, b) => b.day.localeCompare(a.day));

  const byMonth = new Map();
  for (const row of rows) {
    const monthRows = byMonth.get(row.month) ?? [];
    monthRows.push(row);
    byMonth.set(row.month, monthRows);
  }
  const entries = period ? byMonth.get(period) ?? [] : rows;
  const totalsByDonor = new Map();
  for (const entry of entries) {
    if (entry.donorId !== undefined) {
      totalsByDonor.set(entry.donorId, (totalsByDonor.get(entry.donorId) ?? 0) + 1);
    }
  }
  if (!period) {
    // A saved lifetime total can include donations predating the report archive.
    for (const donor of donors) {
      if (!donor) continue;
      const id = donorId(donor);
      const savedTotal = Number(getTextValue(donor.totalDonations));
      if (id !== undefined && Number.isSafeInteger(savedTotal) && savedTotal > (totalsByDonor.get(id) ?? 0)) {
        totalsByDonor.set(id, savedTotal);
      }
    }
  }

  const unique = new Set();
  const groupCounts = Object.fromEntries([...bloodGroups, 'Unknown'].map(group => [group, 0]));
  let missingIds = 0;
  for (const entry of entries) {
    if (entry.donorId === undefined) missingIds++;
    else unique.add(entry.donorId);

    const group = normalizeBloodGroup(getDonationDetailData(entry.donation).bloodGroup);
    groupCounts[bloodGroups.includes(group) ? group : 'Unknown']++;
  }

  const priorPeriod = period ? previousPeriod(period) : '';
  return {
    period,
    entries,
    groups: period ? [[period, entries]] : [...byMonth],
    priorPeriod,
    priorTotal: priorPeriod ? byMonth.get(priorPeriod)?.length ?? 0 : 0,
    uniqueDonors: unique.size,
    missingIds,
    groupCounts,
    totalsByDonor,
  };
}

async function loadClubLogo() {
  try {
    const logo = new Image();
    logo.src = new URL('../../../image/bauet-bdc-report-logo.webp', import.meta.url).href;
    await logo.decode();
    const canvas = document.createElement('canvas');
    canvas.width = logo.naturalWidth;
    canvas.height = logo.naturalHeight;
    canvas.getContext('2d').drawImage(logo, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL('image/png'), aspect: canvas.width / canvas.height };
  } catch {
    return null;
  }
}

export function writeDonationReport(doc, report, { logo = null, generatedOn = reportDay(new Date()) } = {}) {
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const left = 16;
  const content = width - 2 * left;
  const bottom = height - 21;
  const continuationTop = 24;
  const sectionGap = 4;
  const ink = [34, 42, 55];
  const muted = [90, 100, 115];
  const accent = [153, 27, 45];
  const pale = [250, 239, 241];
  const panel = [248, 250, 252];
  const line = [221, 226, 233];
  const period = report.period;
  const title = period ? `${periodLabel(period)} Blood Donation Report` : 'All-Time Blood Donation Report';
  const firstDay = report.entries.findLast(entry => entry.day)?.day;
  const lastDay = report.entries[0]?.day;
  const coverage = period ? periodLabel(period)
    : firstDay ? `All time | ${displayDay(firstDay)} - ${displayDay(lastDay)}` : 'All time';
  let y;
  let repeatHeading;
  let repeatInformation;

  function font(size, weight = 'normal', color = ink) {
    doc.setFont('helvetica', weight);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  }

  function pageHeader(firstPage = false) {
    const headerLogoSize = 17;
    if (logo) {
      const size = 110;
      const logoWidth = Math.min(size, size * logo.aspect);
      const logoHeight = logoWidth / logo.aspect;
      doc.saveGraphicsState();
      doc.setGState(new doc.GState({ opacity: 0.1 }));
      doc.addImage(logo.data, 'PNG', (width - logoWidth) / 2, (height - logoHeight) / 2,
        logoWidth, logoHeight, 'club-logo');
      doc.restoreGraphicsState();
    }
    if (firstPage && logo) {
      const headerWidth = Math.min(headerLogoSize, headerLogoSize * logo.aspect);
      const headerHeight = headerWidth / logo.aspect;
      doc.addImage(logo.data, 'PNG', left, 12 + (headerLogoSize - headerHeight) / 2,
        headerWidth, headerHeight, 'club-logo');
    }
    const start = left + (firstPage && logo ? headerLogoSize + 4 : 0);
    if (firstPage) {
      font(10, 'bold', accent);
      doc.text('BAUET Blood Donation Club', start, 16);
      font(18, 'bold');
      doc.text(title, start, 24);
    }
    font(8, 'normal', muted);
    doc.text(`${coverage}  |  Generated ${displayDay(generatedOn)}`, start, firstPage ? 30 : 16);
    y = firstPage ? 39 : continuationTop;
    doc.setDrawColor(...line);
    doc.line(left, y - 4, width - left, y - 4);
  }

  function addPage() {
    doc.addPage();
    pageHeader();
    repeatHeading?.();
    if (repeatInformation) drawRow(repeatInformation);
  }

  function prepareRow(cells, columns, style = {}) {
    const { size = 9, weight = 'normal', color = ink, fill, gap = 4.1, padding = 2 } = style;
    font(size, weight, color);
    const segments = cells.map((value, index) =>
      doc.splitTextToSize(String(value || '—'), columns[index] - 2 * padding)
    );
    const lines = Math.max(...segments.map(cell => cell.length));
    return { columns, segments, lines, size, weight, color, fill, gap, padding, depth: lines * gap + 2 * padding };
  }

  function prepareInlineRow(parts, indent = 8, trailing = '') {
    const size = 9.5;
    const gap = 4.2;
    const padding = 0.7;
    font(size, 'bold', accent);
    const reserved = trailing ? doc.getTextWidth(trailing) + 4 : 0;
    const available = content - indent - 2 * padding - reserved;
    const lines = [[]];
    let used = 0;
    for (const part of parts) {
      font(size, part.weight, part.color);
      const tokens = part.keepTogether ? [part.text] : part.text.match(/\S+|[^\S\r\n]+|\r\n|\r|\n/g) ?? [];
      for (const token of tokens) {
        if (/^[\r\n]/.test(token)) {
          lines.push([]);
          used = 0;
          continue;
        }
        const pieces = doc.getTextWidth(token) > available ? doc.splitTextToSize(token, available) : [token];
        for (const piece of pieces) {
          const pieceWidth = doc.getTextWidth(piece);
          if (used > 0 && used + pieceWidth > available) {
            lines.push([]);
            used = 0;
          }
          if (!used && !piece.trim()) continue;
          const current = lines.at(-1);
          const last = current.at(-1);
          if (last?.part === part) last.text += piece;
          else current.push({ text: piece, part });
          used += pieceWidth;
        }
      }
    }
    return {
      columns: [content], segments: [lines], lines: lines.length,
      size, gap, padding, indent, trailing, depth: lines.length * gap + 2 * padding,
    };
  }

  function drawRow(row) {
    let offset = 0;
    while (offset < row.lines) {
      if (y + row.gap + 2 * row.padding > bottom) addPage();
      const count = Math.min(row.lines - offset, Math.max(1, Math.floor((bottom - y - 2 * row.padding) / row.gap)));
      const rowHeight = count * row.gap + 2 * row.padding;
      if (row.fill) {
        doc.setFillColor(...row.fill);
        doc.rect(left, y, content, rowHeight, 'F');
      }
      font(row.size, row.weight, row.color);
      let x = left;
      row.segments.forEach((cell, index) => {
        cell.slice(offset, offset + count).forEach((text, indexInCell) => {
          const baseline = y + row.padding + row.gap * (indexInCell + 0.78);
          if (typeof text === 'string') {
            doc.text(text, x + row.padding, baseline);
          } else {
            let start = x + row.padding + row.indent;
            for (const run of text) {
              font(row.size, run.part.weight, run.part.color);
              doc.text(run.text, start, baseline);
              start += doc.getTextWidth(run.text);
            }
          }
        });
        x += row.columns[index];
      });
      if (row.trailing && offset + count === row.lines) {
        font(row.size, 'bold', accent);
        const baseline = y + row.padding + row.gap * (count - 1 + 0.78);
        doc.text(row.trailing, width - left - row.padding, baseline, { align: 'right' });
      }
      offset += count;
      y += rowHeight;
    }
  }

  function startSection(headings, firstRowDepth = 17) {
    repeatHeading = undefined;
    const tableStart = headings.reduce((sum, row) => sum + row.depth, 0);
    const firstBlock = tableStart + Math.min(firstRowDepth, bottom - continuationTop - tableStart);
    if (y + firstBlock > bottom) addPage();
    repeatHeading = () => headings.forEach(drawRow);
    repeatHeading();
  }

  function summaryTitle(label) {
    return prepareRow([label], [content], { size: 11, weight: 'bold', color: accent, padding: 2.4 });
  }

  function startTable(label, headings, columns) {
    startSection([
      summaryTitle(label),
      prepareRow(headings, columns, { size: 8.5, weight: 'bold', color: accent, fill: pale }),
    ]);
  }

  pageHeader(true);
  const total = report.entries.length;
  const change = total - report.priorTotal;
  const comparison = change === 0 ? 'No change' : `${change > 0 ? '+' : ''}${change} vs previous month`;
  const cards = [
    ['Total Donations', String(total), period ? 'Selected month' : 'All recorded donations'],
    ['Unique Donors', String(report.uniqueDonors), 'Distinct Donor IDs'],
    period
      ? ['Previous Month', String(report.priorTotal), `${periodLabel(report.priorPeriod)} | ${comparison}`]
      : ['Dated Months', String(report.groups.filter(([month]) => month).length), 'Months with donations'],
  ];
  const cardWidth = (content - 8) / 3;
  cards.forEach(([label, number, note], index) => {
    const x = left + index * (cardWidth + 4);
    doc.setDrawColor(...line);
    doc.roundedRect(x, y, cardWidth, 25, 2, 2, 'S');
    font(8, 'bold', accent);
    doc.text(label, x + 3, y + 5.5);
    font(17, 'bold');
    doc.text(number, x + 3, y + 15);
    font(7.5, 'normal', muted);
    doc.splitTextToSize(note, cardWidth - 6).forEach((text, lineIndex) => {
      doc.text(text, x + 3, y + 20 + lineIndex * 3);
    });
  });
  y += 29;
  if (report.missingIds) {
    drawRow(prepareRow([`${report.missingIds} donation(s) without a valid Donor ID are excluded from the unique donor count.`],
      [content], { size: 8, color: muted, padding: 1 }));
  }
  drawRow(summaryTitle('Blood Group Breakdown'));
  const groupColumns = bloodGroups.map(() => content / bloodGroups.length);
  drawRow(prepareRow(bloodGroups, groupColumns, { fill: pale, weight: 'bold', size: 8 }));
  drawRow(prepareRow(bloodGroups.map(group => String(report.groupCounts[group])), groupColumns, { weight: 'bold' }));
  y += sectionGap;

  const monthCounts = new Map(report.groups.map(([month, entries]) => [month, entries.length]));
  const years = new Map();
  for (const [month, count] of monthCounts) {
    if (!month) continue;
    const year = month.slice(0, 4);
    years.set(year, (years.get(year) ?? 0) + count);
  }

  if (!period && years.size) {
    const summaryColumns = [content - 34, 34];
    startTable('Yearly Summary', ['Year', 'Donations'], summaryColumns);
    for (const [year, count] of years) drawRow(prepareRow([year, count], summaryColumns));
    y += sectionGap;
  }

  if (period) {
    const widths = [content - 70, 35, 35];
    const [year, month] = period.split('-');
    startTable('Monthly Summary', ['Month', 'Year', 'Donations'], widths);
    drawRow(prepareRow([monthNames[Number(month) - 1], year, String(total)], widths, { padding: 1.25, fill: panel }));
    y += sectionGap;
  } else if (years.size) {
    const yearWidth = 22;
    const widths = [yearWidth, ...monthNames.map(() => (content - yearWidth) / monthNames.length)];
    startTable('Monthly Summary', ['Year', ...monthNames.map(month => month.slice(0, 3))], widths);
    [...years.keys()].forEach((year, rowIndex) => {
      const counts = monthNames.map((_, monthIndex) => {
        const month = String(monthIndex + 1).padStart(2, '0');
        return monthCounts.get(`${year}-${month}`) || '—';
      });
      drawRow(prepareRow([year, ...counts], widths, {
        size: 8.5,
        padding: 1.25,
        fill: rowIndex % 2 === 0 ? panel : undefined,
      }));
    });
    y += sectionGap;
  }
  if (!total) {
    repeatHeading = undefined;
    drawRow(prepareRow(['No donations were recorded for this period.'], [content], { color: muted }));
  }

  const sectionTitle = label => prepareRow([label], [content], { weight: 'bold', color: accent, fill: panel });
  const entryDepth = sections => sections.flatMap(({ heading, lines }) => [heading, ...lines])
    .reduce((sum, row) => sum + row.depth, 0);
  const text = (value, weight, color) => ({ text: String(value), weight, color });
  function labeledLine(fields, trailing) {
    return prepareInlineRow(fields.flatMap(([label, value], index) => [
      ...(index ? [text(' | ')] : []),
      text(`${label}: `, 'bold'),
      text(value || '—'),
    ]), 8, trailing);
  }

  function prepareEntry(entry, index) {
    const detail = getDonationDetailData(entry.donation);
    const phone = formatPhoneForDisplay(entry.donation.phone || entry.donation.contact);
    const name = getTextValue(detail.donorName, 'Anonymous Donor');
    const firstLine = [
      text(`${index + 1}. `, 'bold'),
      text(`${displayDay(entry.day)} - `),
      text(name, 'bold'),
    ];
    const identifiers = [];
    if (detail.bloodGroup && detail.bloodGroup !== '—') identifiers.push(`Blood Group: ${detail.bloodGroup}`);
    if (entry.donorId !== undefined) identifiers.push(`Donor ID: BDC-${entry.donorId}`);
    if (identifiers.length) {
      firstLine.push({ ...text(` (${identifiers.join(' | ')})`, 'bold', accent), keepTogether: true });
    }

    const totalDonations = report.totalsByDonor.get(entry.donorId);
    const donorLines = [
      prepareInlineRow(firstLine, 0),
      labeledLine([['Donation Center', detail.location], ['Department', detail.department]]),
      labeledLine([
        ['Batch', detail.batch], ['Age', detail.age], ['Weight', detail.weight],
        ...(phone ? [['Contact', phone]] : []),
      ], `Total Donation: ${totalDonations ?? 'Not Recorded'}`),
    ];
    if (detail.notes) donorLines.push(labeledLine([['Notes', detail.notes]]));
    if (detail.comment) donorLines.push(labeledLine([['Comment', detail.comment]]));

    const sections = [{ heading: sectionTitle('Donor Information'), lines: donorLines }];
    const patientFields = [
      ['Name', detail.patientName], ['Problem', detail.patientProblem], ['Age', detail.patientAge],
      ['Address', detail.patientAddress], ['Contact', formatPhoneForDisplay(detail.patientContact)],
    ].filter(([, value]) => value);
    if (patientFields.length) {
      const lines = [];
      for (let i = 0; i < patientFields.length; i += 3) {
        lines.push(labeledLine(patientFields.slice(i, i + 3)));
      }
      sections.push({ heading: sectionTitle('Patient Information'), lines });
    }
    return sections;
  }

  for (const [month, entries] of report.groups) {
    if (!entries.length) continue;
    const firstEntry = prepareEntry(entries[0], 0);
    const label = `${month ? periodLabel(month) : 'No Date Provided'} (${entries.length})`;
    const monthHeading = prepareRow([label], [content], { weight: 'bold', color: accent, fill: pale });
    startSection([monthHeading], entryDepth(firstEntry));

    entries.forEach((entry, index) => {
      const sections = index ? prepareEntry(entry, index) : firstEntry;
      const depth = entryDepth(sections);
      if (index && depth <= bottom - continuationTop - monthHeading.depth && y + depth > bottom) addPage();
      for (const { heading, lines } of sections) {
        const firstLine = lines[0];
        if (y + heading.depth + firstLine.gap + 2 * firstLine.padding > bottom) addPage();
        drawRow(heading);
        repeatInformation = heading;
        lines.forEach(drawRow);
        repeatInformation = undefined;
      }
      if (y + 1 < bottom) {
        doc.setDrawColor(...line);
        doc.line(left, y + 1, width - left, y + 1);
      }
      y += 3;
    });
    y += 3;
  }

  doc.setProperties({ title: `${title} - ${coverage}`, author: 'BAUET Blood Donation Club' });
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setDrawColor(...line);
    doc.line(left, height - 16, width - left, height - 16);
    font(8, 'normal', muted);
    doc.text('BAUET Blood Donation Club', left, height - 11);
    doc.text(`Page ${page} of ${pages}`, width - left, height - 11, { align: 'right' });
  }
  return getDonationReportFilename(period);
}

export function getDonationReportFilename(period = '') {
  if (!period) return 'all-time-donation-report.pdf';
  const month = periodLabel(period).toLowerCase().replace(/\s+/g, '-');
  return `monthly-donation-report-${month}.pdf`;
}

export function initDonationReport(form, { getDonors = () => [], onError, onSuccess, onPeriodChange } = {}) {
  if (!form) return;
  const month = form.elements.namedItem('month');
  const year = form.elements.namedItem('year');
  const monthly = form.querySelector('[type="submit"]');
  const allTime = form.querySelector('[data-report-all-time]');
  const [currentYear, currentMonth] = reportDay(new Date()).split('-');
  let donations = null;
  let downloading = false;
  let accessGeneration = 0;

  month.replaceChildren(...monthNames.map((name, index) => new Option(name, String(index + 1).padStart(2, '0'))));
  month.value = currentMonth;

  function updateControls() {
    monthly.disabled = allTime.disabled = donations === null || downloading;
    month.disabled = year.disabled = downloading;
    onPeriodChange?.(getDonationReportData(donations ?? [], `${year.value}-${month.value}`));
  }

  function setDonations(entries) {
    if (entries === null && donations !== null) accessGeneration++;
    donations = entries;
    const selectedYear = year.value || currentYear;
    const years = new Set([currentYear, selectedYear]);
    for (const entry of entries ?? []) {
      const key = entry && getDonationDay(entry).slice(0, 4);
      if (key) years.add(key);
    }
    year.replaceChildren(...[...years].sort((a, b) => Number(b) - Number(a)).map(value => new Option(value, value)));
    year.value = selectedYear;
    updateControls();
  }

  async function download(period, trigger) {
    if (downloading || donations === null) return;
    const report = getDonationReportData(donations, period, getDonors());
    const generation = accessGeneration;
    downloading = true;
    trigger.setAttribute('aria-busy', 'true');
    updateControls();
    try {
      const [Pdf, logo] = await Promise.all([loadJsPdf(), loadClubLogo()]);
      if (donations === null || accessGeneration !== generation) return;
      const doc = new Pdf({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      doc.save(writeDonationReport(doc, report, { logo }));
      onSuccess?.();
    } catch (error) {
      console.error('Failed to generate donation report:', error);
      onError?.('Unable to generate the donation report. Please try again.');
    } finally {
      downloading = false;
      trigger.removeAttribute('aria-busy');
      updateControls();
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    download(`${year.value}-${month.value}`, monthly);
  });
  form.addEventListener('change', updateControls);
  allTime.addEventListener('click', () => download('', allTime));
  setDonations(null);
  return { setDonations };
}
