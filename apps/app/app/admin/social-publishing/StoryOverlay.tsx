import { useEffect, useRef } from 'react';
import { drawStoryText, storyTextLimit } from './socialFrame';

export function StoryOverlay({ text }: { text: string }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const context = canvas.current?.getContext('2d');
        if (!context) return;
        context.clearRect(0, 0, 1080, 1920);
        drawStoryText(context, text.slice(0, storyTextLimit));
    }, [text]);
    return (
        <canvas
            aria-label={text}
            ref={canvas}
            className="pointer-events-none absolute inset-0 size-full"
            width={1080}
            height={1920}
        />
    );
}
