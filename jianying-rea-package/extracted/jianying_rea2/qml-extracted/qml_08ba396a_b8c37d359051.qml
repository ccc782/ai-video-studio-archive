Cimport QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel

import VECreator
import Purchase
import FusionUI
PanelSettingCommonViewContentColumn {
    id: root

    property var viewModel: DraftInspectorVideoAudioViewModel{}

    Component.onCompleted: {
        viewModel.addSubViewModel(audioSettingView.audioSettingViewModel)
    }

    function findFlickableContainer() {                                         
        let flickableItem = undefined;
        let p = parent;
        while (p) {
            if (p instanceof Flickable) {
                flickableItem = p;
                break;
            } else if (p.flickableContainer instanceof Flickable) {
                flickableItem = p.flickableContainer;
                break;
            } else {
                p = p.parent;
            }
        }

        if (!flickableItem) {
            console.log("[track], can not find the flickableItem");
            return;
        }

        audioSettingView.flickableContainer = flickableItem;
    }

    onParentChanged: {
        findFlickableContainer()
    }

    
    Item {
        anchors {
            left: parent.left
            right: parent.right
        }
        
        height: audioSettingView.height
        
        AudioSettingSubView {
            id: audioSettingView

            width: parent.width
            
            viewportHeight: root.containerHeight

            anchors {
                top: parent.top
                left: parent.left
                right: parent.right
            }
        }
    }
    
    Shortcut {
        sequences: VEShortcut.voiceUp
        enabled: root.visible
        onActivated: {
            audioSettingView.audioSettingViewModel.volumeUp(0.1, true, 20.0)
        }
    }
    Shortcut {
        sequences: VEShortcut.voiceDown
        enabled: root.visible
        onActivated: {
            audioSettingView.audioSettingViewModel.volumeDown(0.1, true, -60.0)
        }
    }
}
