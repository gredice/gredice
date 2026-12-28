# Developmental plant generation

Every procedural plant in the game is generated from a shared developmental
organ graph. The production pipeline is:

```text
plant preset
    -> developmental organ graph
    -> PlantRenderData adapter
    -> packed worker data
    -> instanced near, mid, and far renderers
```

Each preset combines appearance with a botanical development program. The
program selects one of six architecture families (`rosette`, `clump`,
`upright`, `vine`, `shrub`, or `tree`) and configures its axes, foliage,
phenology, reproduction, storage organ, and special organs. The same graph
builder therefore supports every entry in `plantTypes` while keeping the
species-specific parameters in the preset catalog.

Graphs are deterministic for a plant definition, lifecycle generation, and
seed. Organs have stable identifiers, parent/child relationships, birth and
maturity generations, health, and development stage. Existing organs keep
their sampled traits while later leaves, branches, flowers, fruit, storage
organs, runners, tendrils, and thorns emerge. Rendering is a separate step, so
topology can be generated, tested, cached, and profiled without constructing
Three.js geometry. Definitions may also opt into leaf senescence, which lowers
organ health, warms and contracts the foliage, then removes it at its recorded
death generation.

## Fruit on the soil

The graph centres a fruit a little under the node it grows from and does not
know its shape. Where that node is near the soil, the render data adapter
sets the fruit down with `restLivingFruit` (`restingProduce.ts`): a long
fruit that hangs leans away from the plant until it fits, down to lying
level, and anything else is lifted to sit on its own lowest point. Fruit
that hangs clear keeps the transform the graph gave it, and a storage root
stays in the soil. A bud that grows tip up sets
`reproduction.produceFacing: 'up'` in its preset.

## Dead plants

A crop that failed is drawn from the same graph. `getDeadPlantDefinition`
marks any definition as `condition: 'dead'` and dries its colours, and the
render data adapter then lets the graph collapse with `createDeadPlantPose`.
The pose gives every stem, stalk, leaf and fruit a new direction, chosen from
the plant's own habit and architecture, and the adapter carries along whatever
is attached to it. A new preset therefore gets its dead variant for free: do
not add a second graph or per-species rules for it.

What reaches the soil rests on it. A leaf or a fruit is not a point: the
pose measures it from the outline of its own mesh (`lib/plantPartSupport.ts`),
settles a leaf that would dip into the soil and sets fruit down at the size it
is drawn, with the same rest height as living fruit. The same measure sizes
the far card, so a new leaf or fruit shape needs no numbers of its own here. The soil is the plant's own ground plane
(`y = 0`), where its stem starts. A raised bed places that plane 0.02 above
bare soil and just under the top of a mulch layer, for living and dead plants
alike, so the pose needs no bed-specific height.

The dead variant keeps the key and the development program of the living
plant. The key seeds the graph, so the plant that dies is the plant that
stood there. Both variants are cached objects, because the template, summary
and sprite caches are keyed by the definition.

The unit tests exercise graph integrity and lifecycle stability for all 50
presets. They also verify that mature graphs honor the organ counts requested
by each definition and that every preset produces finite render data, alive and
dead.
