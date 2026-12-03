Nimport QtQuick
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

Column{
    id: root
    property bool big: false
    anchors.centerIn: parent
    property alias error: errorText.text
    spacing: big ? 16 : 12

    signal retryClicked()

    Image{
        width: big ? 40 : 24
        height: width
        sourceSize: Qt.size(40, 40)
        source: "qrc:/AIModel/resources/failed_big.svg"
        anchors.horizontalCenter: parent.horizontalCenter
    }
    Column{
        spacing: 8
        anchors.horizontalCenter: parent.horizontalCenter
        Text{
            text: i18n.tr("pc_clothvideo_failed_title")
            color: LVColor.Text_Primary
            font: big ? LVFont.H5Headline16 : LVFont.SubtitleMedium14
            verticalAlignment: Text.AlignVCenter
            horizontalAlignment: Text.AlignHCenter
            anchors.horizontalCenter: parent.horizontalCenter
            width: root.width - 32
            wrapMode: Text.WordWrap
        }
        Text{
            id: errorText
            color: LVColor.Text_Tertiary
            font: big ? LVFont.SubtitleRegular14 : LVFont.SubtitleRegular12
            verticalAlignment: Text.AlignVCenter
            horizontalAlignment: Text.AlignHCenter
            anchors.horizontalCenter: parent.horizontalCenter
            wrapMode: Text.WordWrap
            width: root.width - 32
        }
    }
}
