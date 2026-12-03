vimport QtQuick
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
    property string tip: ""
    width: 23
    height: 22

    signal clicked

    Image {
        anchors.fill: parent
        source:  "qrc:/AIModel/resources/ai_model_reset.svg"
        sourceSize: Qt.size(23, 22)

        LVToolTip{
            anchors.fill: parent
            cursorShape: Qt.PointingHandCursor
            text: root.tip
        }
    }    
    
            MouseArea{
                anchors.fill: parent
                cursorShape: Qt.PointingHandCursor
                onClicked: {
                    root.clicked()
                }
            }
}

