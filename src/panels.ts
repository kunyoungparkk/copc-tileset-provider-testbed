import * as Cesium from 'cesium';
import type { Item } from './items.ts';
import type { Probe } from './probe.ts';
import { setStyle, type StyleId, STYLES } from './styles.ts';

function paragraph(text: string, className?: string): HTMLParagraphElement {
  const element = document.createElement('p');
  element.textContent = text;
  if (className !== undefined) element.className = className;
  return element;
}

function itemLink(no: number | undefined, label: string): HTMLAnchorElement {
  const link = document.createElement('a');
  link.textContent = label;
  if (no === undefined) link.setAttribute('aria-disabled', 'true');
  else link.href = `?item=${no}`;
  return link;
}

export function section(side: HTMLElement, title: string): HTMLElement {
  const element = document.createElement('section');
  const heading = document.createElement('h3');
  heading.textContent = title;
  element.append(heading);
  side.append(element);
  return element;
}

export function renderItemList(nav: HTMLElement, items: readonly Item[], current: number | undefined): void {
  const previous = current !== undefined && current > 1 ? current - 1 : undefined;
  const next = current === undefined ? 1 : current < items.length ? current + 1 : undefined;
  const buttons = document.createElement('div');
  buttons.className = 'nav';
  buttons.append(itemLink(previous, '← 이전'), itemLink(next, '다음 →'));
  nav.append(buttons);

  let major = '';
  for (const item of items) {
    if (item.major !== major) {
      major = item.major;
      const heading = document.createElement('h2');
      heading.textContent = major;
      nav.append(heading);
    }
    const link = itemLink(item.no, `${item.no}. ${item.minor}`);
    link.title = item.text;
    if (item.no === current) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
  nav.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });

  document.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLTextAreaElement) return;
    const target = event.key === 'ArrowLeft' ? previous : event.key === 'ArrowRight' ? next : undefined;
    if (target !== undefined) location.search = `?item=${target}`;
  });
}

export function renderGuide(element: HTMLElement, item: Item | undefined): void {
  if (item === undefined) {
    element.append(paragraph('왼쪽 목록에서 시험항목을 고르세요. 항목마다 페이지를 새로 불러와 깨끗한 상태에서 시작합니다.'));
    return;
  }
  element.append(
    paragraph(`${item.no}. ${item.major} › ${item.middle} › ${item.minor}`, 'mono'),
    paragraph(item.text, 'text'),
    paragraph(`확인 방법: ${item.guide}`, 'text'),
  );
}

export function renderControls(element: HTMLElement, probe: Probe, item: Item | undefined, run: (id: string) => void): void {
  element.replaceChildren();
  const buttons = document.createElement('div');
  buttons.className = 'controls';
  for (const [id, action] of probe.actions) {
    const button = document.createElement('button');
    button.textContent = action.label;
    button.dataset.action = id;
    button.onclick = () => run(id);
    buttons.append(button);
  }
  element.append(buttons);

  const provider = probe.provider;
  if (provider === undefined || provider.isDestroyed()) return;
  const select = document.createElement('select');
  for (const [id, definition] of Object.entries(STYLES)) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = definition.label;
    select.append(option);
  }
  // Rebuilt after every action, so it has to start from the style in effect.
  select.value = probe.style;
  select.onchange = () => setStyle(probe, select.value as StyleId);
  const itemStyle = item?.style;
  if (itemStyle !== undefined) {
    const button = document.createElement('button');
    button.textContent = `이 항목의 스타일 적용: ${STYLES[itemStyle].label}`;
    button.onclick = () => {
      setStyle(probe, itemStyle);
      select.value = itemStyle;
    };
    buttons.append(button);
  }
  element.append(select);
}

export function startStatsPanel(element: HTMLElement, scene: Cesium.Scene, probe: Probe): void {
  const output = document.createElement('pre');
  element.append(output);
  let last = '';
  scene.postRender.addEventListener(() => {
    const text = statsText(probe);
    if (text !== last) {
      last = text;
      output.textContent = text;
    }
  });
}

function statsText(probe: Probe): string {
  const provider = probe.provider;
  if (provider === undefined) return '열린 데이터 없음';
  const s = provider.stats();
  const megabytes = (bytes: number): string => `${(bytes / 1e6).toFixed(2)} MB`;
  const lines: string[] = [];
  if (probe.openSnapshot !== undefined) {
    lines.push(`열기 직후  요청 ${probe.openSnapshot.requests}회, ${probe.openSnapshot.bytesRequested.toLocaleString()} B`);
  }
  const share =
    probe.fileBytes === undefined ? '' : ` (파일 크기 대비 ${((s.range.bytesRequested / probe.fileBytes) * 100).toFixed(1)}%)`;
  lines.push(
    `현재      요청 ${s.range.requests}회, ${megabytes(s.range.bytesRequested)}${share}`,
    `재시도 ${s.range.retries}  병합 절약 ${s.range.requestsSaved}  낭비 ${s.range.bytesWasted.toLocaleString()} B`,
  );
  if (probe.fetchCalls > 0) lines.push(`fetch 옵션 호출 ${probe.fetchCalls}회`);
  lines.push(
    `타일 실패 ${probe.tileFailures}  registryEntries ${s.registryEntries}  hierarchy 페이지 ${s.hierarchyPagesExpanded}`,
    `디코딩 Worker  라이브러리 ${probe.workers.bundled}개 · 사용자 ${probe.workers.custom}개`,
    '',
    '예산          승인  보류  거부       최대',
  );
  for (const [name, counter] of Object.entries(s.budget)) {
    lines.push(
      `${name.padEnd(12)}${String(counter.admitted).padStart(6)}${String(counter.deferred).padStart(6)}` +
        `${String(counter.rejected).padStart(6)}${String(counter.peak).padStart(11)}`,
    );
  }
  if (provider.isDestroyed()) lines.push('', 'destroy() 호출됨');
  return lines.join('\n');
}

export function renderError(element: HTMLElement, probe: Probe): void {
  element.replaceChildren();
  if (probe.errorTable.length > 0) {
    const table = document.createElement('table');
    table.innerHTML = '<tr><th>항목</th><th>name</th><th>code</th><th>instanceof</th></tr>';
    for (const row of probe.errorTable) {
      const tr = document.createElement('tr');
      for (const value of [String(row.item), row.name, row.code ?? '(없음)', String(row.isCopcError)]) {
        const td = document.createElement('td');
        td.textContent = value;
        tr.append(td);
      }
      table.append(tr);
    }
    element.append(table);
    return;
  }
  const error = probe.error;
  if (error === undefined) {
    element.append(paragraph('없음'));
    return;
  }
  element.append(
    paragraph(`${error.name}   code: ${error.code ?? '(없음)'}   instanceof CopcTilesetError: ${error.isCopcError}`, 'mono error'),
  );
  const message = document.createElement('pre');
  message.textContent = error.message;
  element.append(message);
}

export function attachPicker(
  element: HTMLElement,
  scene: Cesium.Scene,
  probe: Probe,
  clickState?: () => string,
): void {
  const output = paragraph('지구본을 클릭하면 위치가 표시됩니다.', 'mono text');
  element.append(output);
  const handler = new Cesium.ScreenSpaceEventHandler(scene.canvas);
  handler.setInputAction((event: { position: Cesium.Cartesian2 }) => {
    const position = scene.pickPosition(event.position);
    if (position === undefined) {
      output.textContent = '이 위치에서는 좌표를 얻을 수 없습니다.';
      return;
    }
    const cartographic = Cesium.Cartographic.fromCartesian(position);
    const picked = scene.pick(event.position);
    const provider = probe.provider;
    const tileset = provider !== undefined && !provider.isDestroyed() ? provider.tileset : undefined;
    // Without BATCH_ID, scene.pick returns the tile's content rather than a
    // feature (the library's OVERVIEW, Decision 6), so match on the tileset.
    const onPointCloud =
      tileset !== undefined &&
      (picked?.primitive === tileset || picked?.tileset === tileset || picked?.content?.tileset === tileset);
    probe.pick = {
      lat: Cesium.Math.toDegrees(cartographic.latitude),
      lon: Cesium.Math.toDegrees(cartographic.longitude),
      height: cartographic.height,
      onPointCloud,
    };
    output.textContent =
      `위도 ${probe.pick.lat.toFixed(6)}\n경도 ${probe.pick.lon.toFixed(6)}\n` +
      `높이 ${probe.pick.height.toFixed(2)} m (타원체고)\n대상 ${onPointCloud ? '점군' : '지형'}` +
      compareClick(clickState?.(), probe.pick.height);
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
}

/**
 * Remembers the last click height per state of this item and returns how much
 * higher or lower this click reads than the last one made in the other state
 * (another page load). sessionStorage outlives that reload; when it is
 * unavailable the comparison is simply not shown.
 */
function compareClick(state: string | undefined, height: number): string {
  if (state === undefined) return '';
  const key = `testbed:clicks:${new URLSearchParams(location.search).get('item')}`;
  let lastByState: Record<string, number>;
  try {
    lastByState = JSON.parse(sessionStorage.getItem(key) ?? '{}') as Record<string, number>;
    sessionStorage.setItem(key, JSON.stringify({ ...lastByState, [state]: height }));
  } catch {
    return '';
  }
  const other = Object.keys(lastByState).find((name) => name !== state);
  if (other === undefined) return '';
  const rise = height - lastByState[other]!;
  return `\n${other} 상태보다 ${rise >= 0 ? '+' : ''}${rise.toFixed(1)} m`;
}
