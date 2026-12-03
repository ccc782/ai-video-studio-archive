,import QtQuick

import MaterialPanel
import FusionUI
import GeneralBiz

Item {
    id: root
    anchors.fill: parent 
 
    Item {
        x: MaterialOOBEController.saveAsPresetBtnPos.x + 8
        y: MaterialOOBEController.saveAsPresetBtnPos.y + 8 
        width: 200
        height: 50

        Column {
            id: hintGroup 
            width: 200

            Item {
                height: 8
                width: parent.width
            }

            Text {
                color: LVColor.Alpha60W
                font: LVFont.ButtonSemibold11
                height: 16
                text: i18n.tr("pc_organizer_save_preset_info")
                width: 180
                wrapMode: Text.WordWrap
                verticalAlignment: Text.AlignVCenter
            }
            Item {
                height: 16
                width: parent.width
            }
            Row {
                spacing: 8

                LVButton {
                    focusPolicy: Qt.NoFocus
                    text: i18n.tr("skip_pc")
                    onClicked: {
                        MaterialOOBEController.cancelSaveAsPresetGuide()
                    }
                }
                LVButton {
                    focusPolicy: Qt.NoFocus
                    primary: true
                    text: i18n.tr("save_pc") 
                    onClicked: {
                        MaterialOOBEController.onSavePresetBtnClicked()
                    }
                }
            }
        }
    }

    
}