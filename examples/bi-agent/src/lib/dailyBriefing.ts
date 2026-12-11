import type { Network } from './useHashRoute'

// Informe del día SIMULADO: texto y cifras fijas para la demo; no salen de los mocks ni de ninguna API.
export type Severity = 'alta' | 'media' | 'info'

export const briefing = {
  summary: [
    'La inversión publicitaria de ayer se mantuvo estable, con el costo por lead de Meta Ads 6% por debajo del objetivo.',
    'TikTok Ads trae el mayor crecimiento de alcance de la semana; LinkedIn Ads, en cambio, muestra un CPC al alza.',
    'En Instagram (orgánico) el alcance del perfil sube con los Reels. X Ads mantiene un engagement estable en sus promoted tweets.',
  ],
  kpis: [
    { network: 'meta', ads: true, items: [{ label: 'Inversión (ayer)', value: '$1.240', delta: '+2%' }, { label: 'CPL', value: '$4,80', delta: '-6%' }] },
    { network: 'tiktok', ads: true, items: [{ label: 'Alcance', value: '182 mil', delta: '+14%' }, { label: 'CTR', value: '1,3%', delta: '+0,2 pp' }] },
    { network: 'linkedin', ads: true, items: [{ label: 'Clics', value: '2.310', delta: '-4%' }, { label: 'CPC', value: '$5,90', delta: '+11%' }] },
    { network: 'x', ads: true, items: [{ label: 'Impresiones', value: '96 mil', delta: '+1%' }, { label: 'Engagement', value: '2,1%', delta: '0%' }] },
    { network: 'instagram', ads: false, items: [{ label: 'Alcance orgánico', value: '41 mil', delta: '+9%' }, { label: 'Interacciones', value: '3.870', delta: '+5%' }] },
  ] as { network: Network; ads: boolean; items: { label: string; value: string; delta: string }[] }[],
  alerts: [
    { severity: 'alta', text: 'El CPC de LinkedIn Ads subió 11% en 3 días; revisa las creatividades con menor CTR.', network: 'linkedin' },
    { severity: 'media', text: 'La frecuencia de un conjunto de Meta Ads superó 3,5: posible fatiga de audiencia.', network: 'meta' },
    { severity: 'info', text: 'Un Reel de Instagram duplicó el alcance medio de la semana.', network: 'instagram' },
  ] as { severity: Severity; text: string; network: Network }[],
  recommendations: [
    { text: 'Mover presupuesto de las campañas con CPC alto de LinkedIn Ads hacia las de mejor CTR.', network: 'linkedin' },
    { text: 'Renovar las creatividades del conjunto con frecuencia alta en Meta Ads.', network: 'meta' },
    { text: 'Replicar el formato del Reel destacado en 2 publicaciones más esta semana.', network: 'instagram' },
  ] as { text: string; network: Network }[],
}

// Histórico SIMULADO para el informe completo: cifras inventadas, solo de demostración.
export const history = {
  months: ['Ago', 'Sep', 'Oct', 'Nov (22 d)'],
  // [métrica, ago, sep, oct, nov, lectura]
  table: [
    ['Inversión total', '$31.200', '$33.800', '$38.900', '$32.400', 'En ritmo de cerrar +6% sobre octubre'],
    ['CPL · Meta Ads', '$5,90', '$5,40', '$5,10', '$4,80', 'Cuarto mes consecutivo a la baja'],
    ['ROAS blended', '2,8x', '3,0x', '3,2x', '3,5x', 'Mejor marca del trimestre'],
    ['Alcance total', '1,9 M', '2,1 M', '2,4 M', '2,2 M', 'TikTok compensa la caída de LinkedIn'],
    ['CPC · LinkedIn Ads', '$4,70', '$4,90', '$5,30', '$5,90', 'Sube desde septiembre'],
    ['Engagement orgánico', '3,1%', '3,4%', '3,9%', '4,3%', 'Impulsado por Reels'],
  ] as string[][],
  other: [
    { label: 'Frecuencia media (Meta)', value: '2,9', note: 'Octubre: 2,4. Cerca del umbral de fatiga (3,5).' },
    { label: 'CPM global', value: '$7,20', note: 'Octubre: $7,80. Baja 8% por mejor puja en TikTok.' },
    { label: 'Tasa de conversión web', value: '3,1%', note: 'Septiembre: 2,6%. La landing nueva rinde.' },
    { label: 'Retención de video (3 s)', value: '47%', note: 'Octubre: 41%. Los Reels cortos retienen mejor.' },
    { label: 'Costo por clic medio', value: '$1,35', note: 'Octubre: $1,42. LinkedIn empuja al alza, el resto baja.' },
    { label: 'Share de inversión en TikTok', value: '24%', note: 'Agosto: 11%. Reasignación gradual desde LinkedIn.' },
  ],
  insights: [
    { title: 'Estacionalidad de noviembre', text: 'En los últimos dos años el CPM subió entre 12% y 18% desde la tercera semana de noviembre por la competencia de campañas de fin de año. Este mes aún no ocurre, así que hay una ventana corta para comprar impresiones baratas.' },
    { title: 'Fatiga creativa recurrente en Meta Ads', text: 'En agosto y octubre la frecuencia pasó de 3,5 y el CPL subió 9% y 12% en las dos semanas siguientes. Hoy un conjunto vuelve a esa zona: el patrón sugiere renovar creatividades antes de que el costo reaccione.' },
    { title: 'LinkedIn: el costo sube más rápido que el resultado', text: 'Desde septiembre el CPC acumula +25% mientras los leads por clic se mantienen planos. En el semestre anterior una pausa de 10 días en las audiencias más amplias recuperó el CPC sin perder leads cualificados.' },
    { title: 'El orgánico anticipa a la pauta', text: 'Los formatos que duplican el alcance orgánico en Instagram han rendido entre 15% y 20% mejor como anuncio dos semanas después. El Reel destacado de ayer es un buen candidato.' },
  ],
  risks: [
    'Concentración: Meta Ads aporta 52% de la inversión y 61% de los leads; un cambio de puja afecta casi todo el embudo.',
    'LinkedIn Ads sigue consumiendo presupuesto con eficiencia decreciente por tercer mes seguido.',
    'Un cierre de mes por encima de $39.000 en inversión dejaría poco margen para diciembre.',
  ],
  opportunities: [
    'TikTok escala con CTR estable (1,3%): hay espacio para aumentar 20% su presupuesto sin degradar el costo.',
    'Reutilizar los Reels mejor valorados como anuncios de retargeting en Meta.',
    'Las audiencias similares creadas en octubre muestran un CPL 14% menor que las intereses amplios.',
  ],
  forecast: 'Si el ritmo actual se mantiene, noviembre cerrará con una inversión cercana a $41.000, un CPL de Meta alrededor de $4,90 y un ROAS de 3,4x. El principal riesgo del pronóstico es el alza de CPM de fin de mes.',
  pastRecs: [
    { text: 'Repetir la rotación de creatividades de octubre en Meta Ads: redujo el CPL 11% en 10 días.', network: 'meta' },
    { text: 'Aplicar a LinkedIn Ads la pausa de audiencias amplias que funcionó en el primer semestre.', network: 'linkedin' },
    { text: 'Adelantar la compra de TikTok antes de la última semana, cuando históricamente sube el CPM.', network: 'tiktok' },
    { text: 'Convertir los 2 Reels con mayor alcance del mes en anuncios, como se hizo en septiembre.', network: 'instagram' },
  ] as { text: string; network: Network }[],
}
