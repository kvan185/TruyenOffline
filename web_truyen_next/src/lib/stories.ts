export interface Chapter {
  number: number;
  title: string;
  paragraphs: string[];
}

export interface Story {
  slug: string;
  title: string;
  chineseTitle?: string;
  author: string;
  category: string;
  status: string;
  totalChapters: number;
  description: string;
  chapters: Chapter[];
  rating: number;
  ratingCount: number;
}

export const STORIES: Record<string, Story> = {
  'kiem-lai': {
    slug: 'kiem-lai',
    title: 'Kiếm Lai',
    chineseTitle: '剑来',
    author: 'Phong Hỏa Hí Chư Hầu',
    category: 'Tiên Hiệp • Kiếm Tu',
    status: 'Đầy đủ (1.008 Chương Offline)',
    totalChapters: 1008,
    rating: 4.9,
    ratingCount: 1250,
    description: 'Đại thiên thế giới, không thiếu cái lạ. Trần Bình An, một thiếu niên mồ côi nơi ngõ gốm nhỏ bé nghèo khổ, chỉ có một mảnh lòng son và một hòn đá kỳ dị. Từ trấn Ly Châu bước ra, cậu từng bước gánh vác kiếm đạo và khí vận thiên hạ.',
    chapters: [
      {
        number: 1,
        title: 'Chương 1: Bùn đất trong ngõ gốm',
        paragraphs: [
          'Mùa đông năm ấy tuyết rơi dày đặc. Trong một thị trấn hẻo lánh cách biệt với thế gian, có một thiếu niên mặc áo bông vá chằng vá đụp, tay xách một chiếc sọt tre cũ kỹ đang bước đi từng bước khó nhọc trên nền tuyết trắng xóa.',
          'Thiếu niên tên là Trần Bình An, cha mẹ đều đã qua đời sớm, sống nhờ vào nghề làm gốm và nhặt củi ven núi. Người trong trấn thường gọi cậu là thằng ngốc xóm gốm, bởi dù phải chịu đựng bao nhiêu cơ cực đói rét, nụ cười trên gương mặt rám nắng ấy chưa bao giờ tắt.',
          'Đứng trước cửa lò nung gốm đỏ lửa, một ông lão chống gậy trúc liếc mắt nhìn Bình An, thở dài nói: "Bình An à, thế giới ngoài kia đang biến động dữ dội. Trấn nhỏ này bình yên đã ngàn năm, nhưng sắp tới sẽ có những nhân vật trên trời giáng thế. Ngươi nhỏ bé như hạt cát, liệu có giữ nổi bình an của chính mình?"',
          'Bình An chỉ gãi đầu cười hề hề: "Chỉ cần ngày ngày có củi đốt, có cơm ăn, trong lòng thanh thản thì ở đâu cũng là bình an ạ."'
        ]
      },
      {
        number: 2,
        title: 'Chương 2: Thiếu niên và hòn đá',
        paragraphs: [
          'Sáng sớm hôm sau, tuyết ngừng rơi nhưng cái lạnh thấu xương lại càng thêm buốt giá. Trần Bình An dậy từ lúc trời còn chưa hửng sáng, cầm theo chiếc rìu cùn rỉ sét leo lên sườn núi phía sau trấn.',
          'Trên đường đi, cậu cúi xuống nhặt một hòn đá cuội xám trơn bóng bên bờ suối đóng băng. Hòn đá này có hình thù kỳ dị, bên trong ẩn hiện những đường vân tựa như một lưỡi kiếm nhỏ bị phong ấn đã vạn năm.',
          'Bình An cọ cọ hòn đá vào vạt áo rách, lẩm bẩm: "Đá đẹp thế này, nếu mài nhẵn đặt trong góc sân thì thích mắt lắm." Cậu đâu biết rằng, chính hòn đá vô danh ấy là chìa khóa mở ra cánh cửa số mệnh của toàn bộ thiên hạ.',
          'Gió bấc lại rít lên từng hồi qua khe núi. Thiếu niên nhỏ bé cất hòn đá vào đáy túi vải, bước tiếp về phía đỉnh núi mịt mùng.'
        ]
      },
      {
        number: 3,
        title: 'Chương 3: Điềm báo trời đông',
        paragraphs: [
          'Giữa trưa, từ phương bắc bỗng xuất hiện một dải cầu vồng kỳ lạ xé toạc màn mây mù u ám. Những người tu sĩ ẩn mình trong trấn bắt đầu xôn xao, ánh mắt tràn đầy vẻ kinh hãi lẫn tham lam.',
          '"Khí vận ngàn năm của trấn Ly Châu rốt cuộc đã bắt đầu tan rã!" — một thanh âm vang lên trong bóng tối của ngôi từ đường cổ kính.',
          'Trần Bình An vác bó củi nặng trĩu trên vai trở về ngõ gốm. Cậu ngước nhìn lên bầu trời rực rỡ sắc màu, chỉ thấy mắt hơi chói, rồi lại lẳng lặng nhóm bếp nấu nồi cháo hoa đạm bạc.',
          'Bên ngoài ngõ nhỏ, bước chân của những kẻ ngoại lai mang theo sát khí đã bắt đầu gõ nhịp trên nền đá xanh...'
        ]
      }
    ]
  },
  'pham-nhan-tu-tien': {
    slug: 'pham-nhan-tu-tien',
    title: 'Phàm Nhân Tu Tiên',
    chineseTitle: '凡人修仙传',
    author: 'Vong Ngữ',
    category: 'Tiên Hiệp Cổ Điển',
    status: 'Đầy đủ (2.446 Chương Offline)',
    totalChapters: 2446,
    rating: 5.0,
    ratingCount: 3800,
    description: 'Một thiếu niên bình phàm nơi sơn thôn nghèo khó, cơ duyên xảo hợp bước chân vào giang hồ rồi dấn thân vào con đường tu tiên đầy hiểm ác. Không có linh căn trác tuyệt, chỉ dựa vào sự cẩn trọng, kiên trì và chiếc bình nhỏ Chưởng Thiên Bình.',
    chapters: [
      {
        number: 1,
        title: 'Chương 1: Thiếu niên sơn thôn',
        paragraphs: [
          'Hàn Lập đứng bên sườn đồi, nhìn về phía ngôi làng nhỏ khói lam chiều bốc lên nghi ngút.',
          'Tam thúc từ trong thành trở về, mang theo một cơ hội có thể thay đổi số phận của cả gia đình: Thất Huyền Môn đang tuyển chọn đệ tử.'
        ]
      }
    ]
  }
};

export function getAllStories(): Story[] {
  return Object.values(STORIES);
}

export function getStoryBySlug(slug: string): Story | undefined {
  return STORIES[slug];
}

export function getChapter(slug: string, chapterNum: number): Chapter | undefined {
  const story = STORIES[slug];
  if (!story) return undefined;
  return story.chapters.find((c) => c.number === chapterNum);
}
