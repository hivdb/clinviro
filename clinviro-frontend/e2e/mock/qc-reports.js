/** Made-up quality control reports, as the server saves them in /depot. */

const algorithm = {
  name: 'HIVDB', version: '9.8', publish_date: '2025-01-05'
};

const drug = (name, fullname) => ({name, fullname});
const NRTI = [drug('ABC', 'abacavir'), drug('3TC', 'lamivudine')];
const PI = [drug('ATV/r', 'atazanavir/r')];

const drug_resistance = [{
  gene: 'PR',
  mutations: [{type: 'Other', text: 'L10I'}],
  mutation_types: [
    {name: 'Major', label: 'PI Major Mutations'},
    {name: 'Other', label: 'PR Other Mutations'}
  ],
  comments: [],
  drug_class_results: [{
    drug_class: {name: 'PI', fullname: 'Protease Inhibitors'},
    drug_levels: PI.map(drug => ({drug, level_text: 'Susceptible'})),
    mutation_scores: []
  }]
}, {
  gene: 'RT',
  mutations: [{type: 'NRTI', text: 'M184V'}, {type: 'NRTI', text: 'K65R'}],
  mutation_types: [
    {name: 'NRTI', label: 'NRTI Mutations'},
    {name: 'NNRTI', label: 'NNRTI Mutations'}
  ],
  comments: [{text: 'M184V is made up here.'}, {text: 'So is K65R.'}],
  drug_class_results: [{
    drug_class: {
      name: 'NRTI', fullname: 'Nucleoside Reverse Transcriptase Inhibitors'
    },
    drug_levels: [
      {drug: NRTI[0], level_text: 'Intermediate Resistance'},
      {drug: NRTI[1], level_text: 'High-Level Resistance'}
    ],
    mutation_scores: [
      {mutations: ['M184V'], drug_scores: {'ABC': 15, '3TC': 60}},
      {mutations: ['K65R', 'M184V'], drug_scores: {'ABC': 30, '3TC': 5}}
    ]
  }]
}];

const comparison = {
  PR: [
    {position: 10, prev_codon: 'CTC', prev_aa: 'L', cur_codon: 'ATC', cur_aa: 'I'},
    {position: 12, prev_codon: 'ACA', prev_aa: 'T', cur_codon: 'TCA', cur_aa: 'S'}
  ],
  RT: [
    {position: 184, prev_codon: 'ATG', prev_aa: 'M', cur_codon: 'GTG', cur_aa: 'V'}
  ]
};

const similar_sequences = [{
  type: 'patient_sample', name: 'Testuhura, Nyota', mrid: '40000004',
  vnum: '10X-126VI0004', clinic: 'Sickbay', received_at: '05/07/2010',
  entered_at: '01/14/2026 10:00', distance: 0.512, codon_comparison: comparison
}, {
  type: 'proficiency_sample', source: 'CAP', name: '2026-A-01',
  vnum: '26X-005VI0011', received_at: '01/05/2026',
  entered_at: '01/06/2026 10:00', distance: 1.2,
  codon_comparison: {PR: [], RT: []}
}, {
  type: 'positive_control', note: 'ANCHOR control', lot_number: '262228',
  received_at: null, entered_at: '01/05/2026 10:00', distance: 0,
  codon_comparison: comparison
}];

const common = {
  amplifiable: true, algorithm, test_code: 'AVRT',
  generated_at: '01/15/2026 12:00', generated_by: 's***k@example.com',
  received_at: '01/11/2026', entered_at: '01/12/2026 09:00',
  sequence: {
    filename: 'new.fasta', subtype: 'B (2.30%)',
    gene_sequences: [
      {gene: 'PR', first_aa: 1, last_aa: 99},
      {gene: 'RT', first_aa: 1, last_aa: 240}
    ]
  },
  indels: [], previous_sequences_count: {PR: 1, RT: 1},
  previous_sequences: {}, similar_sequences: [], validation_results: [],
  drug_resistance, notes: '', labnotes: '', is_regenerated_report: false
};

const patient = {
  ...common,
  report_type: 'patient', auto_approved: true,
  patient: {
    ptnum: 101, lastname: 'Testkirk', firstname: 'James T',
    birthday: '03/22/1973', mrid: '20000002'
  },
  physician: {lastname: 'Crusher', firstname: 'Beverly'},
  clinic: {name: 'Sickbay'}, vnum: '26X-010VI0002',
  collected_at: '01/10/2026',
  indels: ['RT:69 insertion', 'RT:70 deletion'],
  previous_sequences: {
    PR: [{
      collected_at: '02/01/2025', entered_at: '02/03/2025',
      vnum: '25X-032VI0001', distance: 0.0412, mutations: 'L90M'
    }]
  },
  similar_sequences,
  validation_results: [
    {level_label: 'Warning', message: 'A made-up warning.'}
  ],
  notes: 'Line one.\nLine two.', labnotes: 'Lab line.'
};

const unamplifiable = {
  ...patient,
  amplifiable: false, algorithm: null, sequence: null, auto_approved: false,
  test_code: 'AVIN', generated_by: null, is_regenerated_report: true,
  patient: {...patient.patient, ptnum: 0}, notes: '', labnotes: ''
};

const posctl = {
  ...common,
  report_type: 'posctl', auto_approved: true, lot_number: '262228',
  similar_sequences: similar_sequences.slice(2)
};

const profsample = {
  ...common,
  report_type: 'profsample', name: '2026-A-01', source: 'CAP',
  vnum: '26X-005VI0011', similar_sequences: similar_sequences.slice(0, 1)
};

module.exports = {patient, unamplifiable, posctl, profsample};
