export interface SecaoExposicao {
	id: string;
	titulo: string;
	paragrafos: string[];
}

export interface ObraInfo {
	slug: string;
	titulo: string;
	subtitulo: string;
	url: string;
	descricao: string;
	corPiso: string;
	corLinha: string;
	corAcento: string;
	corBase: string;
	posicao: [number, number, number];
	alturaBase: number;
	demonstracaoLabel: string;
	demonstracaoDescricao: string;
	proximaSlug: string;
	secoes: SecaoExposicao[];
}

export const COR_PISO_QUARTO = '#ebeae6';
export const COR_PAREDE_QUARTO = '#fafaf8';
export const COR_LINHA_NEUTRA = '#cd9016';

export const OBRAS: ObraInfo[] = [
	{
		slug: 'tracefarm',
		titulo: 'TraceFarm',
		subtitulo: 'Rastreabilidade e passaporte de origem do mel brasileiro',
		url: '/prototipo-p3/obras/tracefarm/',
		descricao: 'Exposição da Obra TraceFarm no protótipo P3 de rotas com canvas 3D vivo.',
		corPiso: '#dce5d8',
		corLinha: '#cd9016',
		corAcento: '#27553b',
		corBase: '#c8ccb8',
		posicao: [2.2, 0, 1.4],
		alturaBase: 0.36,
		demonstracaoLabel: 'Intensidade do lote fictício',
		demonstracaoDescricao: 'Controle interativo da Demonstração da TraceFarm: ajusta a abertura do passo no palco 3D e valida a limpeza de eventos ao sair da Exposição.',
		proximaSlug: 'pde',
		secoes: [
			{
				id: 'abertura',
				titulo: 'Abertura',
				paragrafos: [
					'A TraceFarm organiza a origem de lotes de mel brasileiro em um passaporte público que qualquer comprador lê em segundos. No Quarto, a Vitrine da TraceFarm fica à direita, próxima ao visitante, com o passaporte como Objeto-símbolo acima do vidro.',
					'Ao entrar na Obra, uma linha dourada sai da aresta do vidro e percorre o piso enquanto o Quarto assume o verde-mata e o tom de mel. Todo este texto vive em HTML real por cima do canvas fixo, preservando leitura, busca e acessibilidade.'
				]
			},
			{
				id: 'problema',
				titulo: 'Problema e público',
				paragrafos: [
					'Produtores apícolas e cooperativas precisam comprovar procedência sem depender de sistemas pesados ou relatórios inacessíveis no celular. O comprador final quer ver rapidamente de qual apiário veio o lote fictício, a florada predominante e as etapas de envase.',
					'A arquitetura web separa o conteúdo legível da cena 3D: se o visitante abrir o link direto desta Exposição, a tela chega sem repetir a splash e mostra apenas uma barra discreta de carregamento.'
				]
			},
			{
				id: 'identidade',
				titulo: 'Identidade visual',
				paragrafos: [
					'A paleta cruza oliva, verde-mata e mel, com amarelo reservado apenas para acentos pontuais. A trilha em S dentro do Mini-mundo liga a frente da Vitrine até a Casa do Mel, passando por três marcos de lote.',
					'Durante a rolagem desta Exposição, o palco 3D acompanha a leitura com suavidade sem sequestrar a rolagem nativa do navegador. Quando você volta ao Quarto, a posição de rolagem anterior é restaurada.'
				]
			},
			{
				id: 'como-foi-feito',
				titulo: 'Como foi feito',
				paragrafos: [
					'O protótipo P3 testa exatamente a sobrevivência do contexto WebGL entre esta URL real e o Quarto. O elemento canvas nunca sai do DOM, evitando realocação de memória gráfica e falhas de composição em celulares.',
					'Cada recurso criado especificamente para esta Exposição — gatilhos de rolagem, ouvintes da Demonstração e temporizadores — é registrado em um contexto isolado e desmontado antes da troca de conteúdo.'
				]
			}
		]
	},
	{
		slug: 'pde',
		titulo: 'PDE Solver Studio',
		subtitulo: 'Simulação interativa de equações diferenciais parciais no navegador',
		url: '/prototipo-p3/obras/pde/',
		descricao: 'Exposição da Obra PDE Solver Studio no protótipo P3 de rotas com canvas 3D vivo.',
		corPiso: '#dde1f2',
		corLinha: '#4f62d6',
		corAcento: '#2d3a8c',
		corBase: '#c6cad9',
		posicao: [0.85, 0, -0.35],
		alturaBase: 0.6,
		demonstracaoLabel: 'Amortecimento da onda simulada',
		demonstracaoDescricao: 'Controle interativo da Demonstração de PDE: altera a oscilação do Objeto-símbolo no palco 3D e verifica o encerramento limpo ao trocar de rota.',
		proximaSlug: 'setac2',
		secoes: [
			{
				id: 'abertura',
				titulo: 'Abertura',
				paragrafos: [
					'O PDE Solver Studio transforma equações diferenciais parciais em superfícies táteis que estudantes e engenheiros podem perturbar em tempo real. No Quarto, sua Vitrine ergue-se no segundo degrau do caminho até a porta.',
					'A Passagem tinge o piso de índigo claro enquanto a linha parte da aresta do vidro. O mesmo contexto WebGL continua ativo do início ao fim da visita.'
				]
			},
			{
				id: 'problema',
				titulo: 'Problema e público',
				paragrafos: [
					'Quem aprende dinâmica de ondas e difusão de calor normalmente vê apenas fórmulas estáticas em PDF ou depende de instalações pesadas em laboratório. Trazer a grade de simulação para um Worker JavaScript no navegador elimina essa barreira.',
					'Como a Exposição tem bastante conteúdo para leitura, a página permite rolagem longa nativa e ancora o foco diretamente no título principal assim que a troca termina.'
				]
			},
			{
				id: 'identidade',
				titulo: 'Identidade visual',
				paragrafos: [
					'Índigo profundo ancora a peça, contrastado pelo mapa de calor sobre a superfície facetada do Mini-mundo. As arestas limpas preservam a leitura mesmo em telas de celular sob luz ambiente forte.',
					'Os textos sobre o palco sempre repousam em cartões com contraste próprio para nunca disputar legibilidade com o movimento 3D ao fundo.'
				]
			},
			{
				id: 'como-foi-feito',
				titulo: 'Como foi feito',
				paragrafos: [
					'A grade numérica roda fora da thread principal e devolve buffers transferíveis para deformar a malha sem engasgar a navegação. Ao sair desta Obra, todos os ouvintes e tarefas simuladas são encerrados imediatamente.',
					'Se o visitante clicar rapidamente em outra Obra no meio da Passagem, o pedido anterior é cancelado pelo sinal de aborto e a cena converge direto para o último destino escolhido.'
				]
			}
		]
	},
	{
		slug: 'setac2',
		titulo: 'SETAC² 2026',
		subtitulo: 'Homenagem retrô para a semana acadêmica de computação',
		url: '/prototipo-p3/obras/setac2/',
		descricao: 'Exposição da Obra SETAC² 2026 no protótipo P3 de rotas com canvas 3D vivo.',
		corPiso: '#d9e9e8',
		corLinha: '#176b6b',
		corAcento: '#125454',
		corBase: '#c2d1d0',
		posicao: [-0.9, 0, -1.55],
		alturaBase: 0.8,
		demonstracaoLabel: 'Escala do desktop retrô',
		demonstracaoDescricao: 'Controle interativo da Demonstração da SETAC²: ajusta a inclinação do Objeto-símbolo no palco 3D e testa a desmontagem ao voltar.',
		proximaSlug: 'clipes',
		secoes: [
			{
				id: 'abertura',
				titulo: 'Abertura',
				paragrafos: [
					'A SETAC² 2026 homenageia os computadores pessoais clássicos com um desktop retrô autoral, construído do zero para apresentar a programação do evento. Sua Vitrine ocupa o terceiro ponto da curva do Quarto.',
					'Entrar na Obra dispara a linha em teal pela superfície do piso e traz o texto da Exposição em HTML semântico, pronto para leitores de tela e navegação completa por teclado.'
				]
			},
			{
				id: 'problema',
				titulo: 'Problema e público',
				paragrafos: [
					'Sites de eventos universitários costumam misturar cronogramas longos com pouca personalidade visual. O desafio aqui é unir nostalgia lúdica com informação clara para inscritos, palestrantes e patrocinadores.',
					'Em aparelhos móveis, o retorno pelo gesto de deslizar da borda esquerda precisa levar o visitante de volta ao Quarto sem repetir a splash nem expulsá-lo do site.'
				]
			},
			{
				id: 'identidade',
				titulo: 'Identidade visual',
				paragrafos: [
					'Teal e cinza neutro compõem a base do Mini-mundo, reservando o amarelo apenas para o destaque da marca. Nenhuma logomarca de terceiros entra na construção.',
					'A tipografia clara e o espaçamento confortável tornam a leitura fluida mesmo em telas estreitas de 390 por 844 pixels.'
				]
			},
			{
				id: 'como-foi-feito',
				titulo: 'Como foi feito',
				paragrafos: [
					'A navegação intercepta cliques no mesmo instante em que dispara a Passagem no Three.js, enquanto o HTML completo da rota é buscado em paralelo. O navegador mantém o histórico coerente em cada avanço e recuo.',
					'Com a preferência de movimento reduzido ativada, a Passagem substitui o trajeto de câmera por um esmaecimento curto, mantendo todas as Obras acessíveis.'
				]
			}
		]
	},
	{
		slug: 'clipes',
		titulo: 'Clipes',
		subtitulo: 'Fluxo ágil de corte e publicação de trechos de vídeo',
		url: '/prototipo-p3/obras/clipes/',
		descricao: 'Exposição da Obra Clipes no protótipo P3 de rotas com canvas 3D vivo.',
		corPiso: '#e8dfda',
		corLinha: '#e06324',
		corAcento: '#b84b14',
		corBase: '#cfc7c2',
		posicao: [-2.25, 0, -2.6],
		alturaBase: 1.02,
		demonstracaoLabel: 'Ponto de corte da linha do tempo',
		demonstracaoDescricao: 'Controle interativo da Demonstração de Clipes: move o marcador no Objeto-símbolo e confirma que nada vaza na saída da página.',
		proximaSlug: 'tracefarm',
		secoes: [
			{
				id: 'abertura',
				titulo: 'Abertura',
				paragrafos: [
					'Clipes acelera a seleção, o recorte e a revisão de trechos curtos a partir de gravações longas. No Quarto, é a Vitrine mais alta da curva, logo antes da porta de contato nas Paredes do fundo.',
					'A Passagem desenha a linha laranja desde o vidro até o primeiro plano enquanto o piso adota um cinza quente, mantendo a continuidade física do espaço.'
				]
			},
			{
				id: 'problema',
				titulo: 'Problema e público',
				paragrafos: [
					'Equipes de conteúdo perdem horas marcando minutagens manualmente em editores pesados para extrair poucos segundos aproveitáveis. Uma interface direta no navegador reduz o atrito entre assistir, marcar e aprovar.',
					'Cada trecho da Exposição usa seções reais e âncoras de hash, permitindo compartilhar exatamente um parágrafo específico sem que o roteador interfira na rolagem até o fragmento.'
				]
			},
			{
				id: 'identidade',
				titulo: 'Identidade visual',
				paragrafos: [
					'Grafite clareado forma o corpo dos módulos de edição, com laranja vibrante guiando o olhar para o ponto de corte ativo. As sombras permanecem suaves e econômicas para preservar quadros constantes em celulares intermediários.',
					'Ao alternar entre Clipes e qualquer outra Obra pela segunda vez na mesma sessão, a Passagem encurta para 1 segundo para não cansar quem já conhece o gesto.'
				]
			},
			{
				id: 'como-foi-feito',
				titulo: 'Como foi feito',
				paragrafos: [
					'A mesma instância do WebGLRenderer atende o Quarto e todas as Exposições. Quando a aba vai para segundo plano ou a tela é bloqueada, o laço de renderização pausa para poupar bateria e retoma assim que o visitante volta.',
					'Se o sistema operacional remover o contexto gráfico sob pressão de memória, o palco trata webglcontextlost, restaura o mapa de sombra em webglcontextrestored e volta a desenhar automaticamente.'
				]
			}
		]
	}
];

export function obterObraPorSlug(slug: string): ObraInfo | undefined {
	return OBRAS.find((obra) => obra.slug === slug);
}

export function obterObraPorCaminho(pathname: string): ObraInfo | undefined {
	const limpo = normalizarCaminho(pathname);
	return OBRAS.find((obra) => normalizarCaminho(obra.url) === limpo);
}

export function normalizarCaminho(pathname: string): string {
	if (!pathname) return '/';
	const semMultiplas = pathname.replace(/\/+/g, '/');
	if (semMultiplas === '/') return '/';
	return semMultiplas.endsWith('/') ? semMultiplas : `${semMultiplas}/`;
}

export function ehRotaQuarto(pathname: string): boolean {
	return normalizarCaminho(pathname) === '/prototipo-p3/';
}

export function ehRotaTeste(pathname: string): boolean {
	return normalizarCaminho(pathname) === '/prototipo-p3/teste/';
}
