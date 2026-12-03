0import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Shapes
import Qt.labs.platform
import Qt5Compat.GraphicalEffects
import FusionUI
import HomeScene
import VECreator
import MaterialPanel
import AIModel
import GeneralBiz

Item{
    id: root
    Text{
        id: mainText
        text: i18n.tr("pc_fashionmodel_action_title")
        color: LVColor.Text_Primary
        font: LVFont.H5Headline16
    }

    AIModelResetButton {
        anchors.right: parent.right
        anchors.top: parent.top
        tip: i18n.tr("pc_fashionmodel_clear_photo_hovertip")
        visible: viewModel.clothFilePath != ""
        onClicked: {
            viewModel.clearCloth()
        }
    }    
    AIModelUploadItem{
        id: addArea
        anchors.top: mainText.bottom
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.topMargin: 12
        isCloth: true
        tip: i18n.tr("pc_fashionmodel_suggestion_upload")
        text: i18n.tr("pc_fashionmodel_action_upload")
    }
}

