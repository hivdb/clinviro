/**
 * Fake answers of https://hivdb.stanford.edu/graphql for the few queries of the
 * frontend. The first letters of a sequence decide what it contains.
 */
const {SEQUENCES} = require('./database');

const gene = name => ({name});

const mutation = (geneName, position, AAs, extra = {}) => ({
  gene: gene(geneName), position, AAs, isInsertion: false, isDeletion: false,
  ...extra
});

const KNOWN = {
  [SEQUENCES.prrt]: {
    genes: ['PR', 'RT'], subtype: {name: 'B', distancePcnt: '2.30%'},
    mutations: {PR: ['L10I'], RT: ['K103N', 'M184V']},
    drms: [mutation('RT', 103, 'N'), mutation('RT', 184, 'V')]
  },
  [SEQUENCES.prrtOld]: {
    genes: ['PR', 'RT'], subtype: {name: 'B', distancePcnt: '2.60%'},
    mutations: {PR: ['L90M'], RT: ['K103N', 'M184IV']},
    drms: [
      mutation('PR', 90, 'M'), mutation('RT', 69, '', {isInsertion: true}),
      mutation('RT', 103, 'N'), mutation('RT', 184, 'IV')
    ]
  },
  [SEQUENCES.prrtClean]: {
    genes: ['PR', 'RT'], subtype: {name: 'C', distancePcnt: '4.10%'},
    mutations: {PR: [], RT: []}, drms: []
  },
  [SEQUENCES.int]: {
    genes: ['IN'], subtype: {name: 'CRF01_AE', distancePcnt: '3.00%'},
    mutations: {IN: ['E138K']}, drms: [mutation('IN', 138, 'K')]
  }
};

const INVALID = {
  genes: [], subtype: null, mutations: {}, drms: []
};

const analyze = ({header, sequence}) => {
  const known = KNOWN[sequence] || INVALID;
  return {
    inputSequence: {header},
    // An extra gene that the frontend does not know
    availableGenes: known.genes.length ? [...known.genes, 'CA'].map(gene) : [],
    bestMatchingSubtype: known.subtype,
    alignedGeneSequences: Object.entries(known.mutations).map(
      ([name, texts]) => ({
        gene: gene(name), mutations: texts.map(shortText => ({shortText}))
      })
    ),
    DRMs: known.drms
  };
};

function analyzeMutations(mutations) {
  return ['PR', 'RT', 'IN'].map(name => {
    const texts = mutations.filter(text => text.startsWith(`${name}:`))
      .map(text => text.slice(3));
    return {
      gene: gene(name),
      commentsByTypes: [{
        mutationType: name === 'RT' ? 'NRTI' : 'Major',
        comments: texts.map(text => ({
          text: `Made-up comment about ${text}.`, boundMutation: {text}
        }))
      }, {
        mutationType: 'Other',
        comments: [{text: 'Not shown.', boundMutation: {text: 'X1X'}}]
      }]
    };
  });
}

module.exports = function answerSierra({variables}) {
  const {sequence, sequences, mutations} = variables;
  return {data: {viewer: mutations ? {
    mutationsAnalysis: {drugResistance: analyzeMutations(mutations)}
  } : {
    sequenceAnalysis: (sequences || [sequence]).map(analyze)
  }}};
};
