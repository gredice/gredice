import { Button } from '@gredice/ui/Button';
import { Slider } from '@gredice/ui/Slider';
import type { SocialFrame } from './socialFrame';

export function ComposerFrame({
    story,
    frame,
    onChange,
    disabled,
}: {
    story: boolean;
    frame?: SocialFrame;
    onChange: (value?: SocialFrame) => void;
    disabled: boolean;
}) {
    const ratios: SocialFrame['ratio'][] = story
        ? ['9:16']
        : ['1:1', '4:5', '16:9', '9:16'];
    return (
        <fieldset className="space-y-2" disabled={disabled}>
            <legend className="mb-1.5 text-xs font-medium">
                {story ? 'Kadar Storyja' : 'Kadar objave'}
            </legend>
            <div className="flex flex-wrap gap-1">
                <Button
                    type="button"
                    size="xs"
                    variant={!frame ? 'solid' : 'outlined'}
                    aria-pressed={!frame}
                    onClick={() => onChange(undefined)}
                >
                    {story ? 'Cijeli medij' : 'Izvorno'}
                </Button>
                {ratios.map((ratio) => (
                    <Button
                        type="button"
                        key={ratio}
                        size="xs"
                        variant={frame?.ratio === ratio ? 'solid' : 'outlined'}
                        aria-pressed={frame?.ratio === ratio}
                        onClick={() =>
                            onChange({ x: 50, y: 50, ...frame, ratio })
                        }
                        startDecorator={
                            <span
                                aria-hidden
                                className="h-3 rounded-xs border border-current"
                                style={{
                                    aspectRatio: ratio.replace(':', ' / '),
                                }}
                            />
                        }
                    >
                        {ratio}
                    </Button>
                ))}
            </div>
            {frame && (
                <div className="grid grid-cols-2 gap-5 px-1 pb-1 text-xs">
                    <Slider
                        label="Lijevo – desno"
                        disabled={disabled}
                        value={[frame.x]}
                        min={0}
                        max={100}
                        onValueChange={([x]) => onChange({ ...frame, x })}
                    />
                    <Slider
                        label="Gore – dolje"
                        disabled={disabled}
                        value={[frame.y]}
                        min={0}
                        max={100}
                        onValueChange={([y]) => onChange({ ...frame, y })}
                    />
                </div>
            )}
        </fieldset>
    );
}
