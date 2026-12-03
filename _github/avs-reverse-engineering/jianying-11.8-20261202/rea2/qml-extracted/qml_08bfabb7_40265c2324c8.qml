`import QtQml.Models
import QtQuick
import FusionUI
import FunctionPanel
import RoughCut
import VECreator

PanelSettingBaseView {
    id: roots

    property RoughCutTextTabViewViewModel viewModel: baseViewModel
    ListModel {id: model}

    controlBarVisible: false
    clip: true

    tabModel: model

    Component.onCompleted: {
        model.append({key: "all_contents", name:i18n.tr("all_pc"), customIndex: 0, statKey: 'all'})
        model.append({key: "pause_words", name:i18n.tr("pause_p_c"), customIndex: 1, statKey: 'pause'})
        model.append({key: "repeat_words", name:i18n.tr("repeat_p_c"), customIndex: 2, statKey: 'repeat'})
        model.append({key: "particle_words", name:i18n.tr("modal_p_c"), customIndex: 3, statKey: 'particle'})
    }

    contentView: Item {
        id: content

        TextPanelView {
            id: textPanelView
            visible: true
            viewModel: roots.viewModel.textPanelViewModel
            contentType: currentIndex
            onVisibleChanged: {
                if(textPanelView.visible) {
                    root.flickableInteractive = Qt.binding(function() {return textPanelView.interactive})
                }
            }
            
            Component.onCompleted: {
                textPanelView.viewModel.reloadData()
            }
        }
    }
}
