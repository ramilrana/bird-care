export type Occasion = 'back' | 'hello' | 'morning' | 'afternoon' | 'evening' | 'hungry' | 'thirsty' | 'sick' | 'sad' | 'feed' | 'water' | 'play' | 'clean' | 'medicine' | 'pet' | 'chatter'

/** What birds say. `{name}` is the child's name, at the start with "!" or after a comma, so that it can be left out. Short and kind, and never blaming the child. */
export const LINES: Record<Occasion, string[]> = {
  back: ['{name}! You came back!', 'Welcome back, {name}!', 'Hooray, {name} is here!', 'I missed you, {name}!', '{name}! Look how we grew!', 'There you are, {name}!'],
  hello: ['Hello, {name}!', 'Hi, {name}!', '{name}! Nice to see you!', 'Tweet tweet, {name}!', 'Look, a friend!', 'Come closer, {name}!'],
  morning: ['Good morning, {name}!', 'Rise and shine, {name}!', 'What a lovely morning!', 'Morning, {name}!', 'The sun is up, {name}!', 'Did you sleep well, {name}?'],
  afternoon: ['Good afternoon, {name}!', 'What a lovely day, {name}!', 'Is it play time, {name}?', 'Hello, sunshine!', 'I like this afternoon!', 'How is your day, {name}?'],
  evening: ['Good evening, {name}!', 'The day went by so fast!', 'Nearly bedtime, {name}!', 'What a nice evening!', 'One more game, {name}?', 'I see the evening sky!'],
  hungry: ["I'm hungry!", 'Is there some food, {name}?', 'My tummy is rumbling!', 'I could eat some seeds!', 'Yum, food would be nice!', 'May I have a snack, {name}?'],
  thirsty: ["I'm thirsty!", 'Some water, please, {name}?', 'I would love a drink!', 'Fresh water would be nice!', 'My beak is dry!', 'A sip of water, {name}?'],
  sick: ["I don't feel so well.", 'Can you help me, {name}?', 'Medicine would help me.', 'I need a little care.', 'I feel a bit wobbly.', 'Will you look after me, {name}?'],
  sad: ['Can we play?', 'Shall we play, {name}?', 'I would like a treat!', 'Come and play with me!', 'A little fun, {name}?', "Let's play a game!"],
  feed: ['Yum! Thank you!', 'Thank you, {name}!', 'My favorite seeds!', 'Crunch, crunch! So good!', 'That tastes great, {name}!', 'What a feast!'],
  water: ['Ah, fresh water!', 'Thank you, {name}!', 'Gulp, gulp! So nice!', 'Cool and fresh!', 'Just what I needed, {name}!', 'That feels good!'],
  play: ['Again, again!', 'That was fun, {name}!', 'Whee!', 'You are the best, {name}!', 'I love playing with you!', 'Another treat? Hooray!'],
  clean: ['So clean! Thank you!', 'What a tidy home, {name}!', 'Everything shines!', 'Thank you, {name}!', 'Now I can stretch my wings!', 'Fresh and tidy!'],
  medicine: ['I feel better already!', 'Thank you, {name}!', 'You take good care of me!', 'Good as new!', 'My hero, {name}!', 'I can sing again!'],
  pet: ['That tickles!', 'I like you, {name}!', 'More, please!', 'So soft and gentle!', 'Mmm, right there!', 'You are so kind, {name}!'],
  chatter: ['La la la!', 'I like it here, {name}.', 'What is that over there?', 'My feathers look nice today!', 'Do you like my color, {name}?', 'I can hear the garden birds.', 'You are a good friend, {name}!', 'Tweet!'],
}
/** African greys are the best talkers of all, so they know more. */
export const GREY: Partial<Record<Occasion, string[]>> = {
  back: ['{name}! I kept your place!', 'I practiced your name, {name}!'],
  hello: ['Hello, hello, hello!', 'I know you! You are my friend!', 'Ring, ring! Hello, {name}?'],
  morning: ['Wakey, wakey, {name}!'],
  pet: ['Good friend! Good friend!', 'Scratch my head, {name}!'],
  chatter: ['Ring, ring! It is for you, {name}!', 'I learned a new word: garden!', 'Knock, knock! Who is there?', 'Listen, I can whistle!', 'Pretty bird! That is me!', 'One, two, three, whee!'],
}

export type DogOccasion = 'back' | 'hello' | 'hungry' | 'thanks' | 'pet' | 'chatter' | 'love' | 'pupHello' | 'pupPet' | 'pupChatter'
/** What dogs say, by the same rules. A pup says some things in its own way. */
export const DOG_LINES: Record<DogOccasion, string[]> = {
  back: ['{name}! You are back!', 'Woof! I waited for you, {name}!', 'Hooray, {name} is here!', 'My best friend is back!', '{name}! Let us go for a walk!', 'I kept the garden safe, {name}!'],
  hello: ['Hello, {name}! Wag, wag!', 'Woof! Hi, {name}!', '{name}! What do we do today?', 'I like walking with you, {name}!', 'Woof, woof! Good to see you!', 'Let us see the birds, {name}!'],
  hungry: ['Is there a bone for me?', 'I could eat a bone, {name}!', 'My bowl looks empty.', 'Sniff, sniff. Any bones, {name}?', 'A bone would be lovely!', 'My tummy says woof!'],
  thanks: ['Bones! Thank you, {name}!', 'Yum, yum! Crunch!', 'My favorite! Thank you!', 'You are the best, {name}!', 'What a good bowl of bones!', 'Woof! That means thank you!'],
  pet: ['Right behind the ear!', 'Wag, wag, wag!', 'More, please, {name}!', 'That feels so good!', 'I like you too, {name}!', 'Best hands ever!'],
  chatter: ['Sniff, sniff. I smell a fox!', 'I watch over your birds, {name}.', 'What a nice day for a walk!', 'The birds sing so well!', 'Did you see that butterfly?', 'I like this garden, {name}.', 'Woof! Just saying hello.'],
  love: ['I am so happy with my friend!', 'We make a good team, {name}!', 'Two dogs are better than one!', 'My heart goes wag, wag!', 'Maybe we will have a pup, {name}!', 'We are happy here, {name}!'],
  pupHello: ['Yip! Hi, {name}!', '{name}! Look, I can sit!', 'Yip, yip! Play with me!', 'Hello, {name}! I am little!', 'Is that you, {name}? Yip!', 'I know your name, {name}!'],
  pupPet: ['Hihi, that tickles!', 'Again, {name}, again!', 'Yip! I love that!', 'My tail wags by itself!', 'You are so nice, {name}!', 'Cuddle time!'],
  pupChatter: ['I am growing!', 'I will be big soon, {name}!', 'What is that? And that?', 'I can run so fast!', 'Is the fox bigger than me?', 'Yip! I found my tail!'],
}
