const OPENROUTER_KEY = process.env.OPENROUTER_KEY;

const AREAS = {
  trabalhista: 'Direito Trabalhista',
  consumidor:  'Direito do Consumidor',
  civel:       'Direito Civil',
  criminal:    'Direito Criminal',
  tributario:  'Direito Tributário',
  familia:     'Direito de Família',
  imobiliario: 'Direito Imobiliário'
};

const RECOMENDACOES = {
  aceitar:              'Aceitar o caso',
  recusar:              'Recusar o caso',
  negociar_acordo:      'Buscar acordo extrajudicial',
  solicitar_documentos: 'Solicitar mais documentação',
  indicar_especialista: 'Indicar especialista'
};

const AVISO_CITACOES = `\n\n---\n> ⚠️ **Verificação obrigatória:** as referências legais acima são sugestões de pesquisa geradas por IA. Números de artigos, súmulas e jurisprudências **devem ser conferidos em fonte oficial** (Planalto, STJ, STF, TRT) antes de qualquer uso profissional. Nunca cite este parecer diretamente em peças processuais.`;

async function gerarAnalise(descricao, jevResult) {
  const { default: fetch } = await import('node-fetch');

  const prompt = `Você é um advogado sênior experiente realizando triagem de um novo caso. Analise o relato abaixo e produza um parecer jurídico objetivo para ajudar o escritório a decidir se deve aceitar o caso.

RELATO DO CLIENTE:
"""
${descricao}
"""

ANÁLISE PRELIMINAR (já classificada):
- Área: ${AREAS[jevResult.area] || jevResult.area}
- Probabilidade de êxito estimada: ${jevResult.probabilidade}%
- Complexidade: ${jevResult.complexidade}
- Urgência: ${jevResult.urgencia}
- Recomendação: ${RECOMENDACOES[jevResult.recomendacao] || jevResult.recomendacao}
- Honorários contingenciais viáveis: ${jevResult.honorarios_viaveis ? 'Sim' : 'Não'}

Produza um parecer em português com as seguintes seções em markdown:

## Resumo do Caso
(2-3 linhas descrevendo o núcleo do caso)

## Pontos Fortes
(lista com bullets dos argumentos e provas favoráveis)

## Pontos Fracos e Riscos
(lista com bullets dos riscos, lacunas e argumentos contrários)

## Referências Legais para Pesquisar
(indique APENAS temas jurídicos gerais, institutos do direito e nomes de normas — ex: "CLT, arts. sobre rescisão indireta", "CDC arts. sobre vício do produto", "responsabilidade civil extracontratual". NÃO invente números de processos, datas de decisões, nomes de relatores ou súmulas com numeração específica — essas informações precisam ser verificadas pelo advogado em fonte oficial)

## Estimativa de Valor da Causa
(faixa realista em R$ com justificativa breve baseada nos fatos relatados)

## Próximos Passos
(ações imediatas recomendadas se o escritório aceitar)

Seja direto, técnico e objetivo. Máximo 400 palavras no total.`;

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${OPENROUTER_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'anthropic/claude-haiku-4-5',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 900
    })
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`AI error ${response.status}: ${err}`);
  }

  const data = await response.json();
  const texto = data.choices?.[0]?.message?.content || 'Análise não disponível.';
  return texto + AVISO_CITACOES;
}

module.exports = { gerarAnalise };
