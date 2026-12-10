import { StaticPropInstancesFixture } from '../../../packages/game/tests/StaticPropInstancesFixture';
import { expect, test } from './webglComponentTest';

for (const snow of [false, true]) {
    test(`placed props share batches and match both preview transforms and colors with snow=${snow}`, async ({
        mount,
    }) => {
        const fixture = await mount(<StaticPropInstancesFixture snow={snow} />);
        await expect(fixture).toHaveAttribute('data-result', /.+/);
        expect(
            JSON.parse((await fixture.getAttribute('data-result')) ?? '{}'),
        ).toEqual({
            componentMeshes: 82,
            batchMeshes: 41,
            doubleBatches: 41,
            snowInstances: snow ? 82 : 0,
        });
    });
}
