/**
 * Runtime translations for the shared Mermaid diagram card (8 DSH locales).
 */

export const LOCALE_NS = 'dsh-mermaid-render'

export interface MermaidLabels {
  readonly showSource: string
  readonly showDiagram: string
  readonly fullscreen: string
  readonly close: string
  readonly copySource: string
  readonly copied: string
  readonly exportMenu: string
  readonly copyPng: string
  readonly copySvg: string
  readonly exportFailed: string
  readonly zoomIn: string
  readonly zoomOut: string
  readonly zoomReset: string
  readonly loading: string
  readonly renderFailed: string
  readonly details: string
  readonly emptyFile: string
  readonly invalidUtf8: string
}

export type MermaidLabelKey = keyof MermaidLabels

export const LABELS: Record<'en' | 'zh' | 'ja' | 'de' | 'es' | 'fr' | 'pt' | 'ru', MermaidLabels> = {
  en: {
    showSource: 'Show source',
    showDiagram: 'Show diagram',
    fullscreen: 'Fullscreen',
    close: 'Close',
    copySource: 'Copy source',
    copied: 'Copied',
    exportMenu: 'Export diagram',
    copyPng: 'Copy PNG image',
    copySvg: 'Copy SVG markup',
    exportFailed: 'Export failed',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    zoomReset: 'Reset zoom',
    loading: 'Rendering diagram…',
    renderFailed: 'Could not render Mermaid diagram',
    details: 'Details',
    emptyFile: 'Empty Mermaid file',
    invalidUtf8: 'Could not decode file as UTF-8',
  },
  zh: {
    showSource: '查看源码',
    showDiagram: '查看图表',
    fullscreen: '全屏查看',
    close: '关闭',
    copySource: '复制源码',
    copied: '已复制',
    exportMenu: '导出图表',
    copyPng: '复制 PNG 图片',
    copySvg: '复制 SVG 代码',
    exportFailed: '导出失败',
    zoomIn: '放大',
    zoomOut: '缩小',
    zoomReset: '重置缩放',
    loading: '正在渲染图表…',
    renderFailed: '无法渲染 Mermaid 图表',
    details: '详情',
    emptyFile: '空的 Mermaid 文件',
    invalidUtf8: '无法按 UTF-8 解码此文件',
  },
  ja: {
    showSource: 'ソースを表示',
    showDiagram: '図を表示',
    fullscreen: '全画面表示',
    close: '閉じる',
    copySource: 'ソースをコピー',
    copied: 'コピーしました',
    exportMenu: '図をエクスポート',
    copyPng: 'PNG 画像をコピー',
    copySvg: 'SVG コードをコピー',
    exportFailed: 'エクスポートに失敗しました',
    zoomIn: '拡大',
    zoomOut: '縮小',
    zoomReset: 'ズームをリセット',
    loading: '図を描画しています…',
    renderFailed: 'Mermaid 図を描画できませんでした',
    details: '詳細',
    emptyFile: '空の Mermaid ファイルです',
    invalidUtf8: 'ファイルを UTF-8 としてデコードできませんでした',
  },
  de: {
    showSource: 'Quelltext anzeigen',
    showDiagram: 'Diagramm anzeigen',
    fullscreen: 'Vollbild',
    close: 'Schließen',
    copySource: 'Quelltext kopieren',
    copied: 'Kopiert',
    exportMenu: 'Diagramm exportieren',
    copyPng: 'PNG-Bild kopieren',
    copySvg: 'SVG-Code kopieren',
    exportFailed: 'Export fehlgeschlagen',
    zoomIn: 'Vergrößern',
    zoomOut: 'Verkleinern',
    zoomReset: 'Zoom zurücksetzen',
    loading: 'Diagramm wird gerendert…',
    renderFailed: 'Mermaid-Diagramm konnte nicht gerendert werden',
    details: 'Details',
    emptyFile: 'Leere Mermaid-Datei',
    invalidUtf8: 'Datei konnte nicht als UTF-8 dekodiert werden',
  },
  es: {
    showSource: 'Ver código',
    showDiagram: 'Ver diagrama',
    fullscreen: 'Pantalla completa',
    close: 'Cerrar',
    copySource: 'Copiar código',
    copied: 'Copiado',
    exportMenu: 'Exportar diagrama',
    copyPng: 'Copiar imagen PNG',
    copySvg: 'Copiar código SVG',
    exportFailed: 'Error al exportar',
    zoomIn: 'Acercar',
    zoomOut: 'Alejar',
    zoomReset: 'Restablecer zoom',
    loading: 'Renderizando diagrama…',
    renderFailed: 'No se pudo renderizar el diagrama Mermaid',
    details: 'Detalles',
    emptyFile: 'Archivo Mermaid vacío',
    invalidUtf8: 'No se pudo decodificar el archivo como UTF-8',
  },
  fr: {
    showSource: 'Voir le source',
    showDiagram: 'Voir le diagramme',
    fullscreen: 'Plein écran',
    close: 'Fermer',
    copySource: 'Copier le source',
    copied: 'Copié',
    exportMenu: 'Exporter le diagramme',
    copyPng: 'Copier l’image PNG',
    copySvg: 'Copier le code SVG',
    exportFailed: 'Échec de l’export',
    zoomIn: 'Zoom avant',
    zoomOut: 'Zoom arrière',
    zoomReset: 'Réinitialiser le zoom',
    loading: 'Rendu du diagramme…',
    renderFailed: 'Impossible de rendre le diagramme Mermaid',
    details: 'Détails',
    emptyFile: 'Fichier Mermaid vide',
    invalidUtf8: 'Impossible de décoder le fichier en UTF-8',
  },
  pt: {
    showSource: 'Ver código',
    showDiagram: 'Ver diagrama',
    fullscreen: 'Tela cheia',
    close: 'Fechar',
    copySource: 'Copiar código',
    copied: 'Copiado',
    exportMenu: 'Exportar diagrama',
    copyPng: 'Copiar imagem PNG',
    copySvg: 'Copiar código SVG',
    exportFailed: 'Falha ao exportar',
    zoomIn: 'Aumentar zoom',
    zoomOut: 'Diminuir zoom',
    zoomReset: 'Redefinir zoom',
    loading: 'Renderizando diagrama…',
    renderFailed: 'Não foi possível renderizar o diagrama Mermaid',
    details: 'Detalhes',
    emptyFile: 'Arquivo Mermaid vazio',
    invalidUtf8: 'Não foi possível decodificar o arquivo como UTF-8',
  },
  ru: {
    showSource: 'Показать код',
    showDiagram: 'Показать диаграмму',
    fullscreen: 'На весь экран',
    close: 'Закрыть',
    copySource: 'Копировать код',
    copied: 'Скопировано',
    exportMenu: 'Экспорт диаграммы',
    copyPng: 'Копировать PNG',
    copySvg: 'Копировать SVG',
    exportFailed: 'Ошибка экспорта',
    zoomIn: 'Увеличить',
    zoomOut: 'Уменьшить',
    zoomReset: 'Сбросить масштаб',
    loading: 'Отрисовка диаграммы…',
    renderFailed: 'Не удалось отрисовать диаграмму Mermaid',
    details: 'Подробнее',
    emptyFile: 'Пустой файл Mermaid',
    invalidUtf8: 'Не удалось декодировать файл как UTF-8',
  },
}
