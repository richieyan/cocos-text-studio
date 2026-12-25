import * as cc from 'cc';
import { CurvedSingleText } from './curved-text/CurvedSingleText';

declare global {
    interface Window {
        ccStudio?: { title: CurvedSingleText; cc: typeof cc; root: cc.Node };
    }
}

const { ccclass } = cc._decorator;

@ccclass('StudioExample')
export class StudioExample extends cc.Component {
    private title!: CurvedSingleText;

    start() {
        const root = this.node;
        const node = new cc.Node('Title');
        node.layer = root.layer;
        node.parent = root;
        const title = this.title = node.addComponent(CurvedSingleText);

        if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('studio') === '1') {
            cc.view.setDesignResolutionSize(960, 540, cc.ResolutionPolicy.EXACT_FIT);
            title.configure({ text: '' });
            // The studio and this frame share an origin. No executable input or message listener.
            window.ccStudio = { title, cc, root };
            return;
        }

        title.configure({
            text: 'Level Up!', family: 'system-ui, sans-serif', weight: 900,
            fontSize: 126, maxWidth: 800, maxHeight: 232,
            angle: 35, tilt: .92, spacing: 2,
            topColor: '#fffbd5', bottomColor: '#ffbe24',
            outlineColor: '#c25a1c', shadowColor: '#632046', outline: .081, depth: .085,
            motion: 'pop', duration: .44, stagger: .058,
        });
        const hint = new cc.Node('Replay hint');
        hint.layer = root.layer;
        hint.parent = root;
        hint.setPosition(0, -163, 0);
        const label = hint.addComponent(cc.Label);
        label.fontSize = 23;
        label.lineHeight = 32;
        label.color = new cc.Color(198, 204, 232);
        label.string = 'Tap anywhere to replay';
        root.on(cc.Node.EventType.TOUCH_END, this.replay, this);
        title.play();
    }

    private replay() {
        this.title.play();
    }

    onDestroy() {
        this.node.off(cc.Node.EventType.TOUCH_END, this.replay, this);
        if (typeof window !== 'undefined' && window.ccStudio?.title === this.title) {
            delete window.ccStudio;
        }
    }
}
