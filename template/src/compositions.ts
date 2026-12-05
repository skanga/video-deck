import { CompositionDef } from "./engine";
import { Shot, filmCompositions } from "./kit/timeline";
import { exampleShots } from "./examples/shots";
import { galleryShots } from "./examples/Gallery";

// Your film, in order. Scenes live in src/scenes/ and read their words from src/story.ts.
// `enter` is how each shot arrives: "dip" (default), "handoff" (shared-element morph) or "cut".
// Until you add your own shots, "Video" plays the example film.
export const shots: Shot[] = [
  // { id: "title", component: Title, len: TITLE_LEN },
];

// "Video" is the full film; "Video-<shot>" renders one scene on its own.
// "Example" and "Gallery" are references (src/examples/); remove them when you no longer need them.
export const compositions: CompositionDef[] = [
  ...filmCompositions("Video", shots.length ? shots : exampleShots),
  ...filmCompositions("Example", exampleShots),
  ...filmCompositions("Gallery", galleryShots),
];
