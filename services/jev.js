const OPENROUTER_KEY = process.env.OPENROUTER_KEY;

async function analisarCaso(descricao) {
  const { default: fetch } = await import('node-fetch');

  const body = {
    model: 'typesafe/jev-1.14',
    state: descricao,
    questions: {
      area: {
        type: 'choice',
        instructions: 'Qual a área do direito deste caso jurídico?',
        criteria: {
          trabalhista: 'relação de emprego, demissão, verbas rescisórias, assédio moral, horas extras',
          consumidor: 'relação de consumo, produto defeituoso, cobrança indevida, serviço não prestado, SAC',
          civel: 'contratos, dívidas, responsabilidade civil, danos morais e materiais, posse',
          criminal: 'crimes, infrações penais, defesa criminal, inquéritos policiais',
          tributario: 'impostos, autuações fiscais, restituições, parcelamentos',
          familia: 'divórcio, guarda de filhos, pensão alimentícia, inventário, herança',
          imobiliario: 'compra e venda de imóvel, locação, usucapião, incorporação, condomínio'
        }
      },
      probabilidade_exito: {
        type: 'score',
        instructions: 'Qual a probabilidade de êxito deste caso na justiça, considerando os fatos relatados?',
        criteria: ['sem chance (0-15%)', 'improvável (15-35%)', 'incerto (35-55%)', 'provável (55-75%)', 'muito provável (75-100%)']
      },
      complexidade: {
        type: 'choice',
        instructions: 'Qual a complexidade jurídica e operacional deste caso?',
        criteria: {
          baixa: 'caso simples, documentação clara, jurisprudência consolidada e favorável',
          media: 'requer análise moderada, documentação parcial, jurisprudência dividida',
          alta: 'caso complexo, múltiplas questões jurídicas, provas insuficientes ou contraditórias'
        }
      },
      urgencia: {
        type: 'choice',
        instructions: 'Qual a urgência deste caso considerando prazos legais e risco de dano?',
        criteria: {
          normal: 'sem prazo imediato, pode aguardar análise detalhada com calma',
          urgente: 'prazo prescricional ou processual próximo, dentro de 6 meses',
          critico: 'prazo curtíssimo (menos de 30 dias) ou risco de dano irreparável imediato'
        }
      },
      recomendacao: {
        type: 'choice',
        instructions: 'Qual a recomendação para o escritório de advocacia em relação a este caso?',
        criteria: {
          aceitar: 'caso tem mérito jurídico, vale o investimento de tempo e recursos do escritório',
          recusar: 'caso sem mérito suficiente, probabilidade baixa ou custo-benefício desfavorável',
          negociar_acordo: 'melhor estratégia é buscar acordo extrajudicial antes de acionar a justiça',
          solicitar_documentos: 'necessário mais documentação ou informações para fazer avaliação adequada',
          indicar_especialista: 'fora da área de atuação do escritório, indicar colega especialista'
        }
      },
      honorarios_viaveis: {
        type: 'noul',
        instructions: 'Considerando a probabilidade de êxito e o valor estimado, os honorários de sucesso (contingenciais) são financeiramente viáveis para o escritório aceitar este caso?'
      }
    }
  };

  const response = await fetch('https://openrouter.ai/api/alpha/decisions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${OPENROUTER_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`JEV error ${response.status}: ${err}`);
  }

  const data = await response.json();
  const answers = data.answers;

  const scoreToPercent = (score) => {
    const map = [8, 25, 45, 65, 88];
    const idx = Math.min(Math.max(Math.round(score), 0), 4);
    return map[idx];
  };

  return {
    area: answers.area?.choice || 'civel',
    probabilidade: scoreToPercent(answers.probabilidade_exito?.score ?? 2),
    probabilidade_score: answers.probabilidade_exito?.score ?? 2,
    complexidade: answers.complexidade?.choice || 'media',
    urgencia: answers.urgencia?.choice || 'normal',
    recomendacao: answers.recomendacao?.choice || 'solicitar_documentos',
    honorarios_viaveis: (answers.honorarios_viaveis?.noul ?? 0) > 0.5,
    confiancas: {
      area: answers.area?.confidence ?? 0,
      complexidade: answers.complexidade?.confidence ?? 0,
      urgencia: answers.urgencia?.confidence ?? 0,
      recomendacao: answers.recomendacao?.confidence ?? 0,
      honorarios: answers.honorarios_viaveis?.noul ?? 0
    }
  };
}

module.exports = { analisarCaso };
