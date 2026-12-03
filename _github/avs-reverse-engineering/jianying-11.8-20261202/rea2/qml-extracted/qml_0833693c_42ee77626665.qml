,import QtQuick
import QtQuick.Controls
import FusionUI
import TimeLine

import VECreator

Item {
    id: root

    property TemplateTimelineTrackHeaderViewModel viewModel: TemplateTimelineTrackHeaderViewModel{}

    width: 36
    height: content.count * 24 + (content.count - 1) * content.spacing + content.anchors.margins * 2
    Component.onCompleted: {
        viewModel.componentCompleted();
    }

    Rectangle {
        id: background
        anchors.fill: parent
        visible: content.count > 1
        color: LVColor.Black0B
        radius: 6
    }

    ListView {
        id: content
        anchors.fill: background
        anchors.margins: 4
        spacing: 4
        interactive: false
        model: viewModel.headerItems
        currentIndex: viewModel.currentIndex
        delegate: Rectangle {
            width: 28
            height: 24
            color: ListView.isCurrentItem ? LVColor.Black2
                                          : LVColor.Clear
            radius: 4
            Image {
                width: 16
                height: 16
                anchors.centerIn: parent
                source: modelData.iconUrl
                sourceSize: Qt.size(width*2, height*2)
            }
            MouseArea {
                id: mouseArea
                hoverEnabled: true
                anchors.fill: parent
                cursorShape: Qt.PointingHandCursor
                onClicked: {
                    modelData.clicked();
                }
            }
        }
    }
}
