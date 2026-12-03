
import QtQuick
import Qt5Compat.GraphicalEffects
import GeneralBiz
import MaterialPanel
import TimeLine

import VECreator
import FusionUI
MediaInfoView {
    id: root

    property SoundWaveRenderer waveItem: null

    showCover : false
    showFrames : false

    bkItem: Rectangle {
        id: soundWaveContent
        visible: true
        anchors.fill: parent
        radius: (baseViewModel && baseViewModel.isExpandItemSize) ? 4 : 8
        color: LVColor.Track_Steel

        SoundWaveRenderer {
            id: soundWaveItem
            anchors.fill: parent
            radius:parent.radius
            onRealPaintedSignal: {
                if (waveItem) {
                    waveItem.importItemCompleted()
                }
            }
            onSigSendImportMetrics: {
                if(root.baseViewModel){
                    root.baseViewModel.importMetricsPost(time, render_time, is_use_cache)
                }

            }
        }

        Component.onCompleted: {
            root.waveItem = soundWaveItem
            root.dataItemContent = soundWaveContent
        }
    }

    function updateWaveItem() {
        if (root.baseViewModel && root.waveItem) {
            root.baseViewModel.setWaveItem(root.waveItem)
        }
    }

    onBaseViewModelChanged: {
        if (root.baseViewModel) {
            //root.baseViewModel.setRenderState(root.baseViewModel, true);
        }
        updateWaveItem();
    }
    onWaveItemChanged: updateWaveItem()
}
