"""Private CPU separation. Input is bounded raw stereo PCM at 44.1 kHz."""
import hashlib
import sys
import wave
from pathlib import Path

import numpy as np
import onnxruntime as ort
from scipy.fft import rfft, irfft

RATE = 44100
FFT = 4096
HOP = 1024
BLOCK = 512
MARGIN = 32
STEP = BLOCK - 2*MARGIN
LABELS = ['vocals', 'drums', 'bass', 'piano', 'other']


def models(root):
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    opts.inter_op_num_threads = 1
    hashes = Path(__file__).with_name('checksums.txt').read_text().splitlines()
    checks = {row.split()[1]: row.split()[0] for row in hashes}
    for label in LABELS:
        filename = f'spleeter-5stem-{label}-logits-fp16.onnx'
        data = (root/filename).read_bytes()
        if hashlib.sha256(data).hexdigest() != checks[filename]:
            raise ValueError('Unexpected model digest')
        yield ort.InferenceSession(data, opts, providers=['CPUExecutionProvider'])


def pcm16(samples):
    # Preserve unity gain below the knee. Soften overs from subtraction
    # instead of hard clipping transients at full scale.
    peaks = np.abs(samples) > 31800
    hot = samples[peaks]
    samples = samples.copy()
    samples[peaks] = np.sign(hot) * (31800 + 940*np.tanh((np.abs(hot)-31800)/940))
    return np.rint(samples).astype('<i2').tobytes()


def separate(root, job, full):
    pcm = np.memmap(job/'in.pcm', dtype='<i2', mode='r').reshape(-1, 2)
    length = len(pcm)
    if not RATE <= length <= RATE*240:
        raise ValueError('Audio outside recording limits')
    nets = list(models(root))
    window = np.hanning(FFT+1)[:-1].astype('f')
    labels = LABELS if full else LABELS[:1]
    writers = {}
    for label in labels+['instrumental']:
        f = wave.open(str(job/(label+'.wav')), 'wb')
        f.setparams((2, 2, RATE, length, 'NONE', 'uncompressed'))
        writers[label] = f
    tail = {label: np.zeros((FFT-HOP, 2), 'f') for label in labels}
    for start in range(0, length+FFT-HOP, STEP*HOP):
        # Extra receptive field at each boundary. Overlap-add each frame just once.
        first = start - (MARGIN+3)*HOP
        data = np.zeros(((BLOCK-1)*HOP+FFT, 2), 'f')
        lo, hi = max(0, first), min(length, first+len(data))
        data[lo-first:hi-first] = pcm[lo:hi]/32768.
        frames = np.lib.stride_tricks.sliding_window_view(data.T, FFT, axis=1)[:, ::HOP]
        spec = rfft(frames*window)
        x = np.ascontiguousarray(abs(spec[None, :, :, :1024]))
        logits = np.stack([net.run(['y'], {'x': x})[0][0, :, MARGIN:-MARGIN] for net in nets])
        # Squared ratio masks are equivalent to softmax(2 * logits).
        masks = np.exp(2*(logits-logits.max(axis=0)))
        masks /= masks.sum(axis=0)
        if not np.isfinite(masks).all():
            raise ValueError('Invalid separation')
        # Preserve high frequencies in the residual while extending the vocal mask.
        extra = masks[:, :, :, -64:].mean(axis=-1, keepdims=True)
        for idx, label in enumerate(labels):
            masked = spec[:, MARGIN:-MARGIN].copy()
            masked[:, :, :1024] *= masks[idx]
            masked[:, :, 1024:] *= extra[idx]
            frames_out = irfft(masked)*window/1.5
            block = np.zeros((STEP*HOP+FFT-HOP, 2), 'f')
            block[:FFT-HOP] += tail[label]
            for k in range(4):
                block[k*HOP:k*HOP+STEP*HOP] += frames_out[:,:,k*HOP:(k+1)*HOP].reshape(2,-1).T
            tail[label][:] = block[STEP*HOP:]
            begin = start-3*HOP
            lo, hi = max(0, begin), min(length, begin+STEP*HOP)
            out = block[lo-begin:hi-begin]*32768
            writers[label].writeframesraw(pcm16(out))
            if idx == 0:
                backing = pcm[lo:hi]-out
                writers['instrumental'].writeframesraw(pcm16(backing))
        print(int(99*hi/length), flush=True)
    for f in writers.values():
        f.close()


if __name__ == '__main__':
    separate(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3] == 'full')
