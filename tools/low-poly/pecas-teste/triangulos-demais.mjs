import * as THREE from 'three';
import {
  PALETA_TESTE,
  criarGeometriaPedraIndexada,
  aplicarCorPorGrupos,
} from './_helpers.mjs';

export const ficha = {
  id: 'fixture/triangulos-demais/01',
  nome: 'Triângulos demais para o tipo (fixture ruim — orçamento 6.2)',
  tipo: 'pedra-g', // máximo 60 tris
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'fixture ruim: aglomerado com 156 triângulos declarado como pedra-g (max 60)',
  decisaoManual: 'três blocos de pedra sobrepostos mantendo ângulos bons para testar só orçamento',
  familiasCor: ["pedra"],
};

export const paleta = PALETA_TESTE;

export function criarPeca(semente = ficha.id) {
  const grupo = new THREE.Group();
  grupo.name = 'triangulos-demais';

  const offsets = [
    [0, 0, 0, 1.0],
    [0.14, 0, 0.06, 0.85],
    [-0.12, 0, -0.05, 0.78],
  ];

  const mat = new THREE.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.92,
  });

  offsets.forEach(([x, y, z, esc], i) => {
    const naoIndexada = criarGeometriaPedraIndexada(`${semente}/bloco-${i}`).toNonIndexed();
    aplicarCorPorGrupos(naoIndexada, paleta.familias[1].degraus[1], `${semente}/bloco-${i}`);
    const m = new THREE.Mesh(naoIndexada, mat);
    m.name = `pedra-extra-${i}`;
    m.position.set(x, y, z);
    m.scale.setScalar(esc);
    grupo.add(m);
  });

  return grupo;
}
