"""Generate data/sequences.json, the made-up sequences used by the tests.

Every sequence is the public HXB2 pol reference (GenBank K03455) with codons
replaced by hand. None of them comes from a patient.

Usage: python tests/make_sequences.py HXB2_POL.fasta
"""
import json
import os
import random
import sys

TARGET = os.path.join(os.path.dirname(__file__), 'data', 'sequences.json')

PR, RT, IN = 0, 99, 99 + 560
BASES = 'ACGT'


def edit(codons, changes):
    codons = list(codons)
    for (gene, pos), codon in changes.items():
        codons[gene + pos - 1] = codon
    return codons


def silent_noise(codons, count, seed):
    """Swap third bases that never change the amino acid"""
    rng = random.Random(seed)
    fourfold = {'GT', 'GC', 'GG', 'CT', 'CC', 'CG', 'TC', 'AC'}
    codons = list(codons)
    places = [i for i, c in enumerate(codons) if c[:2] in fourfold]
    for i in rng.sample(places, count):
        others = [b for b in BASES if b != codons[i][2]]
        codons[i] = codons[i][:2] + rng.choice(others)
    return codons


def main(path):
    with open(path) as fp:
        pol = ''.join(line.strip() for line in fp if line[0] != '>')
    codons = [pol[i:i + 3] for i in range(0, len(pol) - 2, 3)]
    prrt = codons[:RT + 300]
    integrase = codons[IN:IN + 288]

    def prrt_seq(changes, noise=0, seed=0):
        return ''.join(edit(silent_noise(prrt, noise, seed), changes))

    def in_seq(changes, noise=0, seed=0):
        shifted = {(0, pos): codon for (_, pos), codon in changes.items()}
        return ''.join(edit(silent_noise(integrase, noise, seed), shifted))

    resistant = {(PR, 30): 'AAT', (PR, 88): 'GAC', (PR, 90): 'ATG',
                 (RT, 41): 'TTG', (RT, 103): 'AAC', (RT, 184): 'GTG',
                 (RT, 215): 'TAC'}
    sequences = {
        'hxb2_prrt': prrt_seq({}),
        # patient A, three time points
        'a1_prrt': prrt_seq({(RT, 103): 'AAC'}, 20, 1),
        'a2_prrt': prrt_seq({**resistant}, 20, 1),
        'a3_prrt_far': prrt_seq({(RT, 184): 'ATR'}, 90, 7),
        'a_in': in_seq({(IN, 140): 'AGC', (IN, 148): 'CAC'}, 10, 2),
        # patient B; identical to A at first, then one codon away
        'b_same_as_a1': prrt_seq({(RT, 103): 'AAC'}, 20, 1),
        'b_near_a1': prrt_seq({(RT, 103): 'AAC', (RT, 181): 'TGT'}, 20, 1),
        # unrelated patient
        'c_prrt': prrt_seq({(PR, 46): 'ATA'}, 70, 3),
        # quality problems
        'insertion': prrt_seq({(RT, 69): 'AGTAGTAGT'}, 40, 4),
        'deletion': prrt_seq({(RT, 67): ''}, 40, 5),
        'stop_and_mixtures': prrt_seq(
            {(RT, 88): 'TAG', (RT, 184): 'RTG', (PR, 82): 'NNN'}, 40, 6),
        'frameshift': prrt_seq({(RT, 200): 'AC'}, 40, 8),
        'partial_rt': ''.join(silent_noise(prrt, 30, 9)[RT + 40:RT + 240]),
        'with_blanks': ' \n'.join(
            prrt_seq({}, 60, 10)[i:i + 60] for i in range(0, 1197, 60)),
        # positive control
        'posctl': prrt_seq({(RT, 184): 'GTG'}, 50, 11),
        'posctl_changed': prrt_seq(
            {(RT, 184): 'GTG', (RT, 188): 'CTT'}, 50, 11),
        # proficiency samples
        'prof': prrt_seq({(PR, 90): 'ATG'}, 60, 12),
        'prof_in': in_seq({(IN, 155): 'CAC'}, 20, 13),
    }
    with open(TARGET, 'w') as fp:
        json.dump(sequences, fp, indent=2)
        fp.write('\n')


if __name__ == '__main__':
    main(sys.argv[1])
