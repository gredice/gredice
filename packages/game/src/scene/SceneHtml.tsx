'use client';

import { Html } from '@react-three/drei/legacy';
import { type ComponentProps, useLayoutEffect, useState } from 'react';

/**
 * HTML that stays over a point in the garden. Drei parks it off screen when it
 * appears and moves it into place with the next frame, but only if that place
 * is new. After a hidden page is shown again it is not, so the HTML would stay
 * away until the camera moves. A new copy each time starts from nothing.
 */
export function SceneHtml(props: ComponentProps<typeof Html>) {
    const [timesHidden, setTimesHidden] = useState(0);
    useLayoutEffect(() => () => setTimesHidden((times) => times + 1), []);

    return <Html key={timesHidden} {...props} />;
}
