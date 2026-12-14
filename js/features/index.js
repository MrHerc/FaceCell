// v3.3 F: feature registrations (imported once by app.js). Order: face swap first, then the smoking Santa.
import { registerFeature } from '../features.js';
import faceswap from './faceswap.js';
import smokeSanta from './smoke_santa.js';

registerFeature(faceswap);
registerFeature(smokeSanta);
