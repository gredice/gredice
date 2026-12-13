import {
    BlobSource,
    BufferTarget,
    Conversion,
    EncodedPacketSink,
    Input,
    MATROSKA,
    MP4,
    Mp4OutputFormat,
    Output,
    QTFF,
    WEBM,
} from 'mediabunny';

const maxBytes = 100 * 1024 * 1024;
const unsupported =
    'Preglednik ne može obraditi ovaj video. Pokušaj s MP4 datotekom (H.264 i AAC) ili odaberi izvorni video bez izmjena.';
const audioUnavailable =
    'Zvuk nije moguće sačuvati. Odaberi video sa zvukom u AAC formatu ili zadrži izvorni video bez izmjena.';

async function hasAudioTracks(file: File, expected: number) {
    if (!expected) return true;
    const result = new Input({ formats: [MP4], source: new BlobSource(file) });
    try {
        const tracks = await result.getAudioTracks();
        if (tracks.length !== expected) return false;
        for (const track of tracks) {
            if (!(await new EncodedPacketSink(track).getFirstPacket()))
                return false;
        }
        return true;
    } finally {
        result.dispose();
    }
}

export async function renderSocialVideo(
    file: Blob,
    width: number,
    height: number,
    draw: (
        context: CanvasRenderingContext2D,
        sourceWidth: number,
        sourceHeight: number,
        paint: (x: number, y: number, width: number, height: number) => void,
    ) => void,
): Promise<File> {
    if (
        typeof VideoEncoder === 'undefined' ||
        typeof VideoDecoder === 'undefined'
    )
        throw new Error(unsupported);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error(unsupported);
    const input = new Input({
        formats: [MP4, QTFF, WEBM, MATROSKA],
        source: new BlobSource(file),
    });
    let tooLarge = false;
    const audioError = new Error(audioUnavailable);
    try {
        const primary = await input.getPrimaryVideoTrack();
        if (!primary) throw new Error(unsupported);
        const audio = await input.getAudioTracks();
        if (
            typeof AudioEncoder === 'undefined' ||
            typeof AudioDecoder === 'undefined'
        ) {
            // Existing AAC packets can still be copied without an audio encoder.
            for (const track of audio) {
                if ((await track.getCodec()) !== 'aac') throw audioError;
            }
        }
        const target = new BufferTarget();
        const conversion = await Conversion.init({
            input,
            output: new Output({
                // Write continuously so the size guard can stop a long encode early.
                format: new Mp4OutputFormat({ fastStart: false }),
                target,
            }),
            tags: {},
            showWarnings: false,
            audio: { codec: 'aac' },
            video: (track) => ({
                discard: track.id !== primary.id,
                codec: 'avc',
                allowTransformationMetadata: false,
                processedWidth: width,
                processedHeight: height,
                process(sample) {
                    context.save();
                    try {
                        draw(
                            context,
                            sample.displayWidth,
                            sample.displayHeight,
                            (x, y, w, h) => {
                                sample.draw(context, x, y, w, h);
                            },
                        );
                    } finally {
                        context.restore();
                    }
                    return canvas;
                },
            }),
        });
        if (
            conversion.discardedTracks.some(({ track }) => track.isAudioTrack())
        )
            throw audioError;
        if (!conversion.isValid || !conversion.utilizedTracks.includes(primary))
            throw new Error(unsupported);
        target.on('write', ({ end }) => {
            if (end > maxBytes && !tooLarge) {
                tooLarge = true;
                void conversion.cancel().catch(() => {});
            }
        });
        await conversion.execute();
        if (target.buffer && target.buffer.byteLength > maxBytes)
            tooLarge = true;
        if (tooLarge || !target.buffer?.byteLength)
            throw new Error(unsupported);
        const rendered = new File([target.buffer], 'gredice.mp4', {
            type: 'video/mp4',
        });
        if (!(await hasAudioTracks(rendered, audio.length))) throw audioError;
        return rendered;
    } catch (error) {
        if (tooLarge)
            throw new Error(
                'Obrađeni video veći je od 100 MB. Odaberi kraći video.',
            );
        if (error === audioError) throw error;
        throw new Error(unsupported);
    } finally {
        input.dispose();
        canvas.width = canvas.height = 0;
    }
}
